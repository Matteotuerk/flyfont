// Filter-Strang: Bedien-Abgleich (Glyphs 4 Handbuch): FL14 Path › Transformations als eigener Dialog, K139 Autohint-Kürzel im TT-Werkzeug
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(300);
  const before = await p.evaluate(() => { const L = window.__ff.app.font.layer('a', window.__ff.app.master); return { a: L.paths[0].pts[0].a.slice(), an: L.anchors.map((x) => [x.x, x.y]) }; });
  await p.evaluate(() => { window.__ff.runCmd('transformations'); }); await sleep(400);
  const has = await p.evaluate(() => ['ff_dx', 'ff_dy', 'ff_origin', 'ff_scaleX', 'ff_scaleY', 'ff_lock', 'ff_slant', 'ff_cursivy'].every((id) => document.getElementById(id)));
  chk(has, 'Dialog mit Translate, Origin, Scale + Schloss, Slant, Cursivy');
  await p.evaluate(() => { const s = (id, v) => { document.getElementById(id).value = v; }; s('ff_dx', '10'); s('ff_dy', '-5'); s('ff_origin', 'o'); s('ff_scaleX', '200'); document.getElementById('ff_dx').dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  await p.evaluate(() => { [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Apply').click(); }); await sleep(250);
  const after = await p.evaluate(() => { const L = window.__ff.app.font.layer('a', window.__ff.app.master); return { a: L.paths[0].pts[0].a.slice(), an: L.anchors.map((x) => [x.x, x.y]) }; });
  chk(after.a[0] === before.a[0] * 2 + 10 && after.a[1] === before.a[1] * 2 - 5, 'Punkt skaliert 200 % um (0,0) und verschoben ' + JSON.stringify([before.a, after.a]));
  chk(!before.an.length || after.an[0][0] === Math.round(before.an[0][0] * 2 + 10), 'Anker mittransformiert ' + JSON.stringify([before.an[0], after.an[0]]));
  await p.evaluate(() => window.__ff.undo ? window.__ff.undo() : window.__ff.runCmd('undo')); await sleep(150);
  const und = await p.evaluate(() => window.__ff.app.font.layer('a', window.__ff.app.master).paths[0].pts[0].a.slice());
  chk(und[0] === before.a[0] && und[1] === before.a[1], 'Undo stellt her');
  // Slant mit Cursivy, Schloss offen
  await p.evaluate(() => { window.__ff.runCmd('transformations'); }); await sleep(300);
  await p.evaluate(() => { const s = (id, v) => { document.getElementById(id).value = v; }; s('ff_dx', '0'); s('ff_dy', '0'); s('ff_origin', 'c'); s('ff_scaleX', '100'); s('ff_slant', '12'); document.getElementById('ff_cursivy').value = '1'; }); await sleep(100);
  await p.evaluate(() => { [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Apply').click(); }); await sleep(250);
  const sl = await p.evaluate(() => window.__ff.app.font.layer('a', window.__ff.app.master).paths[0].pts.map((q) => q.a[0]).join());
  chk(sl !== und.join(), 'Cursivy verändert die Form');
  // K139: Strg+Alt+Umschalt+I im TT-Werkzeug = Autohint, sonst Invert Selection
  await p.evaluate(() => window.__ff.openEdit(['n'], false)); await sleep(200);
  await p.evaluate(() => window.__ff.setTool('ttinstr')); await sleep(150);
  await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'I', code: 'KeyI', ctrlKey: true, altKey: true, shiftKey: true, bubbles: true }))); await sleep(300);
  const tt = await p.evaluate(() => { const L = window.__ff.app.font.layer('n', window.__ff.app.master); return (L.hints || []).filter((h) => h.tt).length; });
  chk(tt > 0, 'Autohint im TT-Werkzeug per Strg+Alt+Umschalt+I (' + tt + ' TT-Hints)');
  // K3: Alt bei offenem Kontextmenü → Set Layer Color, auch in der Übersicht
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  await p.evaluate(() => { window.__ff.setTool('select'); window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); const box = await (await p.$('#editCanvas') || await p.$('canvas')).boundingBox();
  await p.mouse.click(box.x + 40, box.y + 40, { button: 'right' }); await sleep(200);
  let v = await p.evaluate(() => ({ l: document.querySelector('#ctxMenu .ctxLayerCol').hidden, g: document.querySelector('#ctxMenu .ctxGlyphCol').hidden }));
  chk(v.l && !v.g, 'Edit: ohne Alt Glyph Color sichtbar');
  await p.keyboard.down('Alt'); await sleep(80);
  v = await p.evaluate(() => ({ l: document.querySelector('#ctxMenu .ctxLayerCol').hidden, g: document.querySelector('#ctxMenu .ctxGlyphCol').hidden }));
  chk(!v.l && v.g, 'Edit: Alt gedrückt → Set Layer Color');
  await p.evaluate(() => document.querySelector('#ctxMenu .ctxLayerCol [data-ctx-lcolor="4"]').click()); await p.keyboard.up('Alt'); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.font.layer('a', window.__ff.app.master).color === 4), 'Ebenenfarbe gesetzt (Edit)');
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['n', 'A']); window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: 200, y: 200, where: 'font', alt: true, glyph: 'n' } })); }); await sleep(150);
  await p.evaluate(() => document.querySelector('#ctxMenu .ctxLayerCol [data-ctx-lcolor="2"]').click()); await sleep(150);
  const fc = await p.evaluate(() => ['n', 'A'].map((n) => window.__ff.app.font.layer(n, window.__ff.app.master).color));
  chk(fc[0] === 2 && fc[1] === 2, 'Übersicht: Alt-Rechtsklick setzt Ebenenfarbe aller gewählten Glyphen ' + JSON.stringify(fc));
  // E243: Rechtsklick auf ein Segment wählt das Segment, auf die Fläche den Pfad
  await p.keyboard.press('Escape'); await p.evaluate(() => { const a = window.__ff.app; window.__ff.openEdit(['A'], false); }); await sleep(250);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [[100, 0], [500, 0], [500, 400], [100, 400]].map((q) => ({ a: q, l: q, r: q })) }]; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(200);
  let s2 = await p.evaluate(() => window.__ff.screenOf([500, 200]));
  await p.mouse.click(s2[0], s2[1], { button: 'right' }); await sleep(200);
  let sel = await p.evaluate(() => [...window.__ff.app.sel].sort().join());
  const items = await p.$$eval('#ctxMenu .mi', (els) => els.map((e) => e.textContent).join('|'));
  chk(sel === 'n:0:1,n:0:2' && /Reverse/.test(items), 'Segment: beide Punkte gewählt + Pfadbefehle (' + sel + ')');
  await p.keyboard.press('Escape'); s2 = await p.evaluate(() => window.__ff.screenOf([300, 200]));
  await p.mouse.click(s2[0], s2[1], { button: 'right' }); await sleep(200);
  sel = await p.evaluate(() => [...window.__ff.app.sel].sort().join());
  chk(sel === 'n:0:0,n:0:1,n:0:2,n:0:3', 'Fläche: ganzer Pfad gewählt (' + sel + ')');
  await p.keyboard.press('Escape');
  // E245/E246: leere Fläche → Add Horizontal/Vertical Hint (Stamm an der Klickstelle) und Reverse All Contours
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [[100, 0], [180, 0], [180, 400], [100, 400]].map((q) => ({ a: q, l: q, r: q })) }]; L.hints = []; L.anchors = []; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(150);
  let s3 = await p.evaluate(() => window.__ff.screenOf([400, 200]));
  await p.mouse.click(s3[0], s3[1], { button: 'right' }); await sleep(200);
  let it3 = await p.$$eval('#ctxMenu .mi:not([disabled])', (els) => els.map((e) => e.textContent.trim()));
  chk(it3.includes('Add Horizontal Hint') && it3.includes('Add Vertical Hint') && it3.includes('Reverse All Contours'), 'leere Fläche: Hints + Reverse All Contours ' + JSON.stringify(it3));
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Reverse All Contours').click()); await sleep(150);
  const rv = await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).paths[0].pts.map((q) => q.a.join(',')).join(' '));
  chk(rv !== '100,0 180,0 180,400 100,400', 'Reverse All Contours dreht den Pfad (' + rv + ')');
  s3 = await p.evaluate(() => window.__ff.screenOf([140, 200]));
  await p.mouse.click(s3[0] + 0, s3[1], { button: 'right' }); await sleep(200); await p.keyboard.press('Escape');
  await p.evaluate(() => { window.__ff.app.sel.clear(); }); s3 = await p.evaluate(() => window.__ff.screenOf([60, 200]));
  await p.mouse.click(s3[0], s3[1], { button: 'right' }); await sleep(200);
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Add Vertical Hint').click()); await sleep(150);
  const vh = await p.evaluate(() => (window.__ff.app.font.layer('A', window.__ff.app.master).hints || []).filter((h) => !h.h && !h.tt).length);
  chk(vh === 1, 'Add Vertical Hint ohne Auswahl setzt einen Stamm-Hint (' + vh + ')');
  // K059: Remove Overlap für alle Master
  const kc = await p.evaluate(() => { const c = window.__ff.cmdById ? window.__ff.cmdById.get('removeOverlapAll') : null; return c ? c.keys : (window.__ff.commands || []).find((x) => x.id === 'removeOverlapAll'); });
  chk(kc === 'Ctrl+Alt+Shift+O' || (kc && kc.keys === 'Ctrl+Alt+Shift+O'), 'Remove Overlap for all Masters = Strg+Alt+Umschalt+O');
  // E218/E219: Bild-Kontextmenü
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const c = document.createElement('canvas'); c.width = 400; c.height = 1000; c.getContext('2d').fillRect(0, 0, 400, 1000); L.paths = []; L.image = { path: 'x.png', data: c.toDataURL(), x: -200, y: -300, sx: 2, sy: 2, angle: 0, locked: true, alpha: 0.5 }; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(400);
  s3 = await p.evaluate(() => window.__ff.screenOf([300, 300]));
  await p.mouse.click(s3[0], s3[1], { button: 'right' }); await sleep(200);
  it3 = await p.$$eval('#ctxMenu .mi', (els) => els.map((e) => e.textContent.trim()));
  chk(it3.includes('Unlock Image') && it3.includes('Set Crop to Layer Bounds') && it3.includes('Reset Crop'), 'Bild: Unlock Image, Set Crop to Layer Bounds, Reset Crop');
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Set Crop to Layer Bounds').click()); await sleep(150);
  const cr = await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).image.crop);
  chk(/^\{\{\d+, \d+\}, \{\d+, \d+\}\}$/.test(cr || ''), 'Zuschnitt auf Ebenengrenzen ' + cr);
  await p.mouse.click(s3[0], s3[1], { button: 'right' }); await sleep(200);
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Unlock Image').click()); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).image.locked === false), 'Unlock Image entsperrt');
  await p.mouse.click(s3[0], s3[1], { button: 'right' }); await sleep(200);
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Reset Crop').click()); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).image.crop == null), 'Reset Crop');
  // P-I06: Mask-Kästchen für gewählte Pfade, wirkt nur auf Formen darunter
  await p.keyboard.press('Escape');
  await p.evaluate(() => { const a = window.__ff.app; a.settings.sidebar = true; const L = a.font.layer('A', a.master); delete L.image; const sq = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((q) => ({ a: q, l: q, r: q })) }); L.paths = [sq(0, 0, 400, 400), sq(100, 100, 300, 300)]; a.sel = new Set([0, 1, 2, 3].map((i) => 'n:1:' + i)); window.__ff.changed('layer'); window.__ff.changed('sel'); }); await sleep(300);
  const mb = await p.$('[data-pal="stroke"] input[data-stk="mask"]'); chk(!!mb, 'Stroke-Palette zeigt „Mask“ beim gewählten Pfad');
  if (mb) { await mb.click(); await sleep(250); }
  const fp = await p.evaluate(() => { const a = window.__ff.app; return { m: (a.font.layer('A', a.master).paths[1].attr || {}).mask, n: a.font.flatPaths('A', a.master).length }; });
  chk(fp.m === 1 && fp.n === 2, 'Maske schneidet ein Loch in die Form darunter ' + JSON.stringify(fp));
  const fo = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths.reverse(); window.__ff.changed('layer'); return a.font.flatPaths('A', a.master).length; });
  chk(fo === 1, 'Maske unten in der Reihenfolge wirkt nicht auf die Form darüber (' + fo + ')');
  // E313: Pen-Point-Felder im Info-Feld, Verlauf verändert die Kontur
  await p.evaluate(() => { const a = window.__ff.app; a.settings.infoBox = true; const L = a.font.layer('A', a.master); const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: false, attr: { strokeWidth: 40 }, pts: [q(0, 0), q(300, 0), q(600, 0)] }]; a.sel = new Set(['n:0:1']); window.__ff.changed('layer'); window.__ff.changed('sel'); }); await sleep(300);
  const pf = await p.evaluate(() => ['width', 'height', 'angle', 'pos', 'progIn', 'progOut'].every((k) => document.getElementById('ibpen_' + k)));
  chk(pf, 'Info-Feld zeigt Pen-Point-Felder W/H/∠/Lage/Verlauf ein/aus');
  const area = () => p.evaluate(() => { const a = window.__ff.app; const P = a.font.flatPaths('A', a.master); let s = 0; for (const c of P) { const pts = c.pts; for (let i = 0; i < pts.length; i++) { const A = pts[i].a, B = pts[(i + 1) % pts.length].a; s += A[0] * B[1] - B[0] * A[1]; } } return Math.round(Math.abs(s / 2)); });
  await p.evaluate(() => { const el = document.getElementById('ibpen_width'); el.value = '120'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  const a1 = await area(); const pw = await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('A', a.master).paths[0].pts[1]; return JSON.stringify(q.nd && q.nd.userData); });
  chk(/120/.test(pw), 'Breite 120 als Pen Point gespeichert ' + pw);
  await p.evaluate(() => { window.__ff.app.sel = new Set(['n:0:1']); window.__ff.changed('sel'); }); await sleep(200);
  await p.evaluate(() => { const el = document.getElementById('ibpen_progOut'); el.value = '2'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  const a2 = await area(); chk(a2 > a1 * 1.03, 'Verlauf aus = 2 verteilt die Breite weiter ins Segment (Fläche ' + a1 + ' → ' + a2 + ')');
  // L047: Taste I = TrueType Instructor/HOI (ein Knopf), Umschalt+I wechselt
  await p.evaluate(() => { window.__ff.setTool('select'); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }); await sleep(100);
  const tl = []; const sI = async () => { await p.keyboard.down('Shift'); await p.keyboard.press('I'); await p.keyboard.up('Shift'); };
  for (const f of [() => p.keyboard.press('i'), sI, () => p.keyboard.press('i'), sI]) { await f(); await sleep(80); tl.push(await p.evaluate(() => window.__ff.app.tool)); }
  chk(tl.join() === 'ttinstr,hoi,hoi,ttinstr', 'I: TrueType Instructor, Umschalt+I: HOI, I bleibt bei der sichtbaren Variante ' + tl.join());
  chk(await p.evaluate(() => !document.querySelector('[data-tool="hoi"]') && !!document.querySelector('[data-tool="ttinstr"].hasMenu')), 'ein Knopf für TT Instructor/HOI mit Menü');
  await p.evaluate(() => window.__ff.setTool('select'));
  // K7/K8: Tags-Untermenü nur mit Tags, Strich bei teilweiser Zuordnung
  const tg = await p.evaluate(async () => { const ff = window.__ff; const a = ff.app; for (const g of a.font.glyphs) if (g.extra) delete g.extra.tags; a.fontSel = new Set(['n', 'A']);
    const subs = () => { window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: 200, y: 200, where: 'font', glyph: 'n' } })); return [...document.querySelectorAll('#ctxMenu .mi.sub .lb')].map((x) => x.textContent); };
    const none = subs().includes('Tags'); window.__ffov.setTags(['n'], ['round'], 'add'); const has = subs().includes('Tags');
    const it = [...document.querySelectorAll('#ctxMenu .mi.sub')].find((x) => x.querySelector('.lb').textContent === 'Tags'); const ck = it ? [...it.querySelectorAll('.subPop .mi')].map((b) => b.querySelector('.ck').textContent + b.querySelector('.lb').textContent) : [];
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return { none, has, ck }; });
  chk(!tg.none && tg.has && tg.ck.includes('–round'), 'Tags-Menü: fehlt ohne Tags, Strich bei teilweiser Zuordnung ' + JSON.stringify(tg));
  // E241/E259: Rechtsklick auf Strich-Pfad → Add Pen Point an der Stelle, Expand Outline
  await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(); window.__ff.openEdit(['A'], false); }); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: false, attr: { strokeWidth: 40 }, pts: [q(0, 0), q(600, 0)] }]; L.hints = []; a.sel.clear(); window.__ff.setTool('select'); window.__ff.changed('layer'); }); await sleep(200);
  let s4 = await p.evaluate(() => window.__ff.screenOf([200, 0])); await p.mouse.click(s4[0], s4[1], { button: 'right' }); await sleep(200);
  let it4 = await p.$$eval('#ctxMenu .mi', (els) => els.map((e) => e.textContent.trim()));
  chk(it4.includes('Add Pen Point') && it4.includes('Expand Outline'), 'Strich-Pfad: Add Pen Point + Expand Outline im Kontextmenü');
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Add Pen Point').click()); await sleep(200);
  const pp4 = await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('A', a.master).paths[0]; const f = (P.attr && P.attr.penPoints) || []; return { n: P.pts.length, k: f.length, s: f[0] && f[0].s, t: f[0] && +f[0].t.toFixed(2) }; });
  chk(pp4.n === 2 && pp4.k === 1 && pp4.s === 0 && Math.abs(pp4.t - 1 / 3) < 0.03, 'Pen Point frei an der Klickstelle (Glyphs 4: ohne neuen Knoten) ' + JSON.stringify(pp4));
  // E234: ein Punkt + Add Horizontal Hint = Ghost Hint
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: true, pts: [q(100, 0), q(200, 0), q(200, 700), q(100, 700)] }]; L.hints = []; a.sel = new Set(['n:0:2']); window.__ff.changed('layer'); window.__ff.runCmd('addHHint'); }); await sleep(150);
  const gh = await p.evaluate(() => JSON.stringify(window.__ff.app.font.layer('A', window.__ff.app.master).hints));
  chk(/"ghost":"top"/.test(gh), 'ein Punkt + Add Horizontal Hint = Ghost Hint ' + gh);
  // E239: Rechtsklick auf Punkt eines gesperrten Pfads → Unlock Path
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths[0].locked = true; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(150);
  s4 = await p.evaluate(() => window.__ff.screenOf([200, 700])); await p.mouse.click(s4[0], s4[1], { button: 'right' }); await sleep(200);
  it4 = await p.$$eval('#ctxMenu .mi', (els) => els.map((e) => e.textContent.trim()));
  chk(it4.includes('Unlock Path'), 'gesperrter Pfad: Unlock Path ' + it4.slice(0, 4).join('|'));
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Unlock Path').click()); await sleep(150);
  chk(await p.evaluate(() => !window.__ff.app.font.layer('A', window.__ff.app.master).paths[0].locked), 'Pfad entsperrt');
  /* P-J01–J03: Stroke-Palette Glyphs 4 (W immer da, Position %, Ende an Achse ausgerichtet) */
  await p.evaluate(() => { const a = window.__ff.app; a.settings.sidebar = true; const L = a.font.layer('A', a.master); L.components = []; const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: false, pts: [q(100, 0), q(300, 400)] }]; a.sel = new Set(); window.__ff.changed('layer'); }); await sleep(300);
  chk(!!(await p.$('[data-pal="stroke"] input[data-stk="strokeWidth"]')), 'W-Feld ohne Kontur sichtbar');
  await p.$eval('[data-pal="stroke"] [data-stk="strokeWidth"]', (e) => { e.value = 40; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  const yb = await p.evaluate(() => window.__ff.app.font.bounds('A', window.__ff.app.master).yMax); chk(yb > 405, 'Butt-Ende schräg über 400: ' + yb);
  await p.click('[data-pal="stroke"] [data-stk="lineCapEnd"][data-v="4"]'); await sleep(250);
  const ya = await p.evaluate(() => window.__ff.app.font.bounds('A', window.__ff.app.master).yMax); chk(Math.abs(ya - 400) < 0.6, 'Ende an X-Achse ausgerichtet: yMax 400 = ' + ya);
  const ph = await p.$('[data-pal="stroke"] [data-stk="lineCapEnd"][data-v="4"]'); await ph.evaluate((e) => e.scrollIntoView({ block: 'center' })); await sleep(100); const r = await ph.boundingBox(); await p.mouse.move(r.x + 5, r.y + 5); await p.mouse.down(); await sleep(650); await p.mouse.up(); await sleep(150);
  chk(await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].some((e) => e.textContent.includes('Y Axis'))), 'Gedrückt halten → Achsen-Menü');
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.includes('Y Axis')).click()); await sleep(250);
  chk(await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).paths[0].attr.lineCapEnd) === 6, 'Y-Achse gewählt (6)');
  await p.click('[data-pal="stroke"] [data-stk="pct"][data-v="100"]'); await sleep(200);
  chk(await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).paths[0].attr.strokePos) === 0, 'Position rechts 100 % → strokePos 0');
  /* P-A08: Stroke-Abschnitt sitzt sichtbar am unteren Rand der Seitenleiste */
  const pin = await p.evaluate(() => { const sb = document.getElementById('sidebar'); sb.scrollTop = 0; const s = document.querySelector('.palCtx [data-pal="stroke"]'); if (!s) return null; const a = sb.getBoundingClientRect(), r = s.closest('.palCtx').getBoundingClientRect(); return [Math.round(a.bottom), Math.round(r.bottom), Math.round(r.top)]; });
  chk(pin && Math.abs(pin[0] - pin[1]) < 3 && pin[2] < pin[0], 'Stroke fest unten sichtbar ' + JSON.stringify(pin));
  /* FL04: Filter-Dialog ohne Abdunkeln, Glyphe bleibt sichtbar */
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: true, pts: [q(100, 0), q(400, 0), q(400, 600), q(100, 600)] }]; a.sel = new Set(); window.__ff.changed('layer'); window.__ff.runCmd('fRoundCorners'); }); await sleep(300);
  const fl = await p.evaluate(() => { const d = document.getElementById('dialog'); const r = d.querySelector('.dlgBox').getBoundingClientRect(); const c = document.getElementById('editCanvas').getBoundingClientRect(); return { side: d.classList.contains('side'), bg: getComputedStyle(d).backgroundColor, cx: (c.left + c.right) / 2, left: r.left }; });
  chk(fl.side && /0\)$|transparent/.test(fl.bg) && fl.left > fl.cx, 'Filter-Dialog rechts ohne Abdunkeln ' + JSON.stringify(fl));
  await p.keyboard.press('Escape'); await sleep(150);
  /* E229: Sharpen Corner mit nur einem Punkt der runden Ecke */
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const q = (x, y, l, r) => ({ a: [x, y], l: l || [x, y], r: r || [x, y] }); L.paths = [{ closed: true, pts: [q(0, 0), q(300, 0), q(300, 250, null, [300, 278]), q(250, 300, [278, 300]), q(0, 300)] }]; a.sel = new Set(['n:0:2']); window.__ff.changed('layer'); }); await sleep(200);
  await p.evaluate(() => { const c = document.getElementById('editCanvas').getBoundingClientRect(); window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: c.left + 100, y: c.top + 100 } })); }); await sleep(200);
  chk(await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].some((e) => e.textContent.trim() === 'Sharpen Corner')), 'Sharpen Corner im Menü bei einem Punkt');
  await p.keyboard.press('Escape'); await p.evaluate(() => window.__ff.runCmd('sharpenCorner')); await sleep(200);
  const spts = await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).paths[0].pts.map((q) => q.a.join(',')));
  chk(spts.length === 4 && spts.includes('300,300'), 'Ecke spitz bei 300,300 ' + JSON.stringify(spts));
  /* E238: Connect Nodes / Close Open Paths an offenen Enden */
  const menuAt = async (sel) => { await p.evaluate((sel) => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: false, pts: [q(0, 0), q(200, 0)] }, { closed: false, pts: [q(220, 0), q(400, 100)] }]; a.sel = new Set(sel); window.__ff.changed('layer'); const c = document.getElementById('editCanvas').getBoundingClientRect(); window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: c.left + 100, y: c.top + 100 } })); }, sel); await sleep(200);
    const r = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].map((e) => e.textContent.trim())); await p.keyboard.press('Escape'); return r; };
  let mi = await menuAt(['n:0:1', 'n:1:0']); chk(mi.includes('Connect Nodes'), 'Connect Nodes bei zwei Enden ' + mi.join('|'));
  mi = await menuAt(['n:0:1']); chk(mi.includes('Close Open Paths'), 'Close Open Paths bei einem Ende ' + mi.join('|'));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
