// Strang Features: Add Glyphs mit Rezepten und Bereichen, Batch Rename, Glyph-Info-Fenster, eigene GlyphData
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  // Marken mit Ankern vorbereiten
  await F(() => { const f = window.__ff.app.font; const m = f.masters[0]; window.__ff.addGlyphsFrom('acutecomb ogonekcomb');
    const sq = (x, y, w, h) => ({ closed: true, pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((a) => ({ a, l: a.slice(), r: a.slice(), smooth: false })) });
    const A = f.layer('a', m); A.paths = [sq(50, 0, 400, 500)]; A.width = 500; A.anchors = [{ name: 'top', x: 250, y: 500 }, { name: 'ogonek', x: 420, y: 0 }];
    const ac = f.layer('acutecomb', m); ac.paths = [sq(-40, 550, 80, 120)]; ac.anchors = [{ name: '_top', x: 0, y: 500 }];
    const og = f.layer('ogonekcomb', m); og.paths = [sq(-30, -150, 60, 150)]; og.anchors = [{ name: '_ogonek', x: 0, y: 0 }];
    for (const n of ['f', 'i']) { const L = f.layer(n, m); L.paths = [sq(40, 0, 80, 600)]; L.width = 200; } });
  // Add Glyphs-Dialog mit Rezepten und Bereich
  await F(() => { window.__ff.runCmd('addGlyphs'); }); await sleep(120);
  ok(await F(() => /a\+acutecomb=aacute/.test(document.querySelector('.agHelp').textContent)), 'Add Glyphs zeigt Rezept-Syntax');
  await F(() => { document.querySelector('#dlgAdd').value = 'a+acutecomb=aacute a+ogonekcomb@ogonek=aogonek f+f+i=f_f_i exclam=exclamdown Α:Γ x+qqq=nope'; }); await p.click('#dlgBtns .primary'); await sleep(200);
  const r = await F(() => { const f = window.__ff.app.font, m = f.masters[0]; const c = (n) => f.glyph(n) ? f.layer(n, m).components.map((k) => k.ref + '@' + k.x + ',' + k.y).join(' ') + ' w' + f.layer(n, m).width : null; return { aacute: c('aacute'), aogonek: c('aogonek'), ffi: c('f_f_i'), excl: c('exclamdown'), greek: ['Alpha', 'Beta', 'Gamma'].every((n) => f.glyph(n)), nope: !!f.glyph('nope') }; });
  ok(r.aacute === 'a@0,0 acutecomb@250,0 w500', 'aacute: Akzent auf Anker top (' + r.aacute + ')');
  ok(r.aogonek === 'a@0,0 ogonekcomb@420,0 w500', 'aogonek: auf Anker ogonek (' + r.aogonek + ')');
  ok(r.ffi === 'f@0,0 f@200,0 i@400,0 w600', 'f_f_i nebeneinander (' + r.ffi + ')');
  ok(r.excl && r.excl.startsWith('exclam@0,0'), 'exclamdown aus einer Komponente');
  ok(r.greek, 'Bereich Α:Γ legt Alpha, Beta, Gamma an'); ok(!r.nope, 'Rezept mit fehlenden Teilen wird nicht gebaut');
  // Batch Rename: Suffix anfügen, dann Liste mit Tausch
  await F(() => { window.__ff.app.fontSel = new Set(['a', 'aacute']); window.__ff.app.font.project.kerning = [{ left: 'a', right: 'f', value: -10 }]; window.__ff.app.font.project.features = 'feature ss02 {\n  sub a by aacute;\n} ss02;'; });
  await F(() => { window.__ff.runCmd('batchRename'); }); await sleep(120);
  await F(() => { const el = document.querySelector('#brA'); el.value = 'sc'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(60);
  ok(await F(() => /a → a\.sc/.test(document.querySelector('#brPrev').textContent)), 'Vorschau: a → a.sc');
  await p.screenshot({ path: '/tmp/ffshots/gl-batch.png' }); await p.click('#dlgBtns .primary'); await sleep(200);
  let s = await F(() => { const f = window.__ff.app.font; return { a: !!f.glyph('a.sc') && !f.glyph('a'), comp: f.layer('aacute.sc', f.masters[0]).components[0].ref, kern: f.project.kerning[0].left, fea: f.project.features }; });
  ok(s.a && s.comp === 'a.sc' && s.kern === 'a.sc' && /sub a\.sc by aacute\.sc;/.test(s.fea), 'Suffix .sc: Komponenten, Kerning, Features folgen');
  await F(() => { window.__ff.app.fontSel = new Set(); window.__ff.runCmd('batchRename'); }); await sleep(120);
  await p.click('[data-br="list"]'); await sleep(60);
  await F(() => { const el = document.querySelector('#brA'); el.value = 'f=i\ni=f'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await p.click('#dlgBtns .primary'); await sleep(200);
  s = await F(() => { const f = window.__ff.app.font; return f.layer('f_f_i', f.masters[0]).components.map((c) => c.ref).join(','); });
  ok(s === 'i,i,f', 'Rename List mit Tausch f↔i (Komponenten jetzt ' + s + ')');
  await F(() => window.__ff.runCmd('undo')); await sleep(100);
  ok(await F(() => { const f = window.__ff.app.font; return f.layer('f_f_i', f.masters[0]).components.map((c) => c.ref).join(','); }) === 'f,f,i', 'Ein Rückgängig-Schritt für alles');
  // Glyph Info-Fenster
  await F(() => { window.__ff.runCmd('glyphInfoWin'); }); await sleep(200);
  await F(() => { const el = document.querySelector('#gwQ'); el.value = 'ä'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  ok(await F(() => document.querySelector('.gwRow .gwName').textContent === 'adieresis'), 'Suche „ä“ findet adieresis');
  await F(() => { const el = document.querySelector('#gwQ'); el.value = '0416'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  ok(await F(() => /Zhe-cy/.test(document.querySelector('.gwRow .gwName').textContent)), 'Suche 0416 findet Zhe-cy');
  await p.click('.gwRow input'); await sleep(40); await p.screenshot({ path: '/tmp/ffshots/gl-info.png' }); await p.click('#dlgBtns .primary'); await sleep(150);
  ok(await F(() => !!window.__ff.app.font.glyph('Zhe-cy')), 'Add to Font legt Zhe-cy an');
  // Eigene GlyphData
  const xml = '<?xml version="1.0"?><glyphData><glyph name="Flylogo" unicode="E001" category="Symbol" subCategory="Other"/><glyph name="aacute" unicode="E0E1" category="Letter" case="lower"/></glyphData>';
  await F((x) => { const r = window.__ffx.GT.parseGlyphDataXML(x); window.__ffx.GT.setRows(r); }, xml); await sleep(60);
  ok(await F(() => window.__ff.app.font.glyphForChar(String.fromCodePoint(0xE001)) === 'Flylogo'), 'Eigene GlyphData: U+E001 heißt Flylogo');
  await F(() => window.__ff.addGlyphsFrom(String.fromCodePoint(0xE001))); ok(await F(() => { const g = window.__ff.app.font.glyph('Flylogo'); return g && g.unicode === 0xE001; }), 'Zeichen anlegen nutzt eigenen Namen und Unicode');
  await F(() => { window.__ff.runCmd('glyphInfoWin'); }); await sleep(150); await F(() => { const el = document.querySelector('#gwQ'); el.value = 'Flylogo'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(80);
  ok(await F(() => /custom/.test(document.querySelector('.gwRow .gwName').innerHTML)), 'Glyph Info zeigt eigene Einträge als „custom“'); await p.keyboard.press('Escape');
  await F(() => window.__ffx.GT.setRows([]));
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
