// Strang Features: Import von OTF/TTF/UFO, SVG- und PDF-Umrisse, SVG aus der Zwischenablage (Illustrator)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const ctx = b.defaultBrowserContext(); await ctx.overridePermissions('file://', ['clipboard-read', 'clipboard-write']).catch(() => {});
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  const openBytes = (path, name) => F(async (arr, name) => { const f = new File([new Uint8Array(arr)], name); await window.__ffx.IM.openFile(f); }, Array.from(fs.readFileSync(path)), name);
  // TTF (Carlito: quadratisch, GPOS-Kerning)
  const t0 = Date.now(); await openBytes('/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf', 'Carlito-Regular.ttf'); await sleep(300);
  let r = await F(() => { const f = window.__ff.app.font; const A = f.glyph('A'); const L = A && A.layers[f.masters[0]]; return { n: f.glyphs.length, fam: f.project.familyName, upm: f.project.unitsPerEm, A: L && L.paths.length, w: L && L.width, uni: A && A.unicode, kern: (f.project.kerning || []).length, groups: f.glyphs.filter((g) => g.leftGroup || g.rightGroup).length, fea: (f.project.features || '').match(/feature \w{4}/g) || [], name: window.__ff.app.fileName, curve: L && L.paths.some((P) => P.pts.some((q) => q.l[0] !== q.a[0] || q.l[1] !== q.a[1])) }; });
  ok(r.n > 2000 && r.fam === 'Carlito' && r.upm === 2048, 'TTF geöffnet: ' + r.n + ' Glyphen, ' + r.fam + ', UPM ' + r.upm + ' (' + (Date.now() - t0) + ' ms)');
  ok(r.A >= 2 && r.uni === 65 && r.w > 1000, 'A mit Konturen, Unicode, Breite ' + r.w);
  ok(r.kern > 100 && r.groups > 10, 'Kerning ' + r.kern + ' Werte, ' + r.groups + ' Glyphen mit Gruppen');
  ok(r.fea.length >= 3, 'Features übernommen: ' + r.fea.slice(0, 8).join(', '));
  ok(r.name === 'Carlito-Regular.glyphs', 'Speichert als .glyphs');
  const kv = await F(() => { const f = window.__ff.app.font; return window.__ff.app.font.project.kerning.length && require === undefined; }).catch(() => null);
  // Wieder exportierbar
  const ex = await F(() => { try { const r = window.__ff.exportFonts({ otf: true, instances: [window.__ff.app.font.project.instances[0]] }); return r.files[0].data.length; } catch (e) { return 'ERR ' + e.message; } });
  ok(typeof ex === 'number' && ex > 50000, 'Import wieder als OTF exportierbar (' + ex + ' Byte)');
  // eigenes OTF (CFF)
  await openBytes('/tmp/GlyphsUnitTestSans-Thin.otf', 'GlyphsUnitTestSans-Thin.otf'); await sleep(200);
  r = await F(() => { const f = window.__ff.app.font; return { n: f.glyphs.length, A: f.glyph('A') && f.glyph('A').layers[f.masters[0]].paths.length }; });
  ok(r.n >= 8 && r.A >= 1, 'OTF (CFF) geöffnet: ' + r.n + ' Glyphen');
  // UFO-Ordner und Designspace
  const readDir = (dir, base) => { const out = []; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const full = dir + '/' + e.name; if (e.isDirectory()) out.push(...readDir(full, base + '/' + e.name)); else out.push([base + '/' + e.name, fs.readFileSync(full, 'utf8')]); } return out; };
  const ufo = readDir('/tmp/gl/x/glyphslib-6.17.2/tests/data/TestReencode-Regular.ufo', 'TestReencode-Regular.ufo');
  await F(async (list) => { const m = new Map(list.map(([pp, t]) => [pp, new File([t], pp.split('/').pop())])); await window.__ffx.IM.openFolderFiles(m, 'TestReencode-Regular.ufo'); }, ufo); await sleep(200);
  r = await F(() => ({ n: window.__ff.app.font.glyphs.length, fam: window.__ff.app.font.project.familyName }));
  ok(r.n > 3, 'UFO-Ordner geöffnet: ' + r.n + ' Glyphen (' + r.fam + ')');
  // UFOZ (ZIP)
  const { execSync } = require('child_process'); execSync('cd /tmp/gl/x/glyphslib-6.17.2/tests/data && rm -f /tmp/t.ufoz && python3 -c "import shutil; shutil.make_archive(\'/tmp/t\', \'zip\', \'.\', \'TestReencode-Regular.ufo\')" && mv /tmp/t.zip /tmp/t.ufoz');
  await openBytes('/tmp/t.ufoz', 't.ufoz'); await sleep(200); ok(await F(() => window.__ff.app.font.glyphs.length) > 3, '.ufoz (ZIP) geöffnet');
  // SVG-Datei in eine Glyphe
  await F(() => { window.__ff.runCmd('new'); }); await sleep(100); await p.keyboard.press('Enter'); await sleep(100); await p.keyboard.press('Enter'); await sleep(150);
  await F(() => window.__ff.openEdit(['O'], true)); await sleep(150);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 700"><g transform="translate(10 0)"><circle cx="300" cy="350" r="250"/><rect x="200" y="250" width="200" height="200" rx="20"/></g><path d="M0 700 l50 -100 h50 z"/></svg>';
  await F(async (s) => { await window.__ffx.IM.importOutlinesFile(new File([s], 'o.svg')); }, svg); await sleep(150);
  r = await F(() => { const a = window.__ff.app; const L = a.font.layer('O', a.master); const bb = (P) => { const xs = P.pts.map((q) => q.a[0]), ys = P.pts.map((q) => q.a[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round); }; return L.paths.map((P) => P.pts.length + ':' + bb(P).join(',')); });
  ok(r.length === 3 && r[0] === '4:60,100,560,600' && r[2].endsWith(':0,0,100,100'), 'SVG: Kreis, abgerundetes Rechteck, Pfad, y gespiegelt, viewBox unten = Grundlinie (' + r.join(' | ') + ')');
  // PDF-Datei
  await F(() => { const a = window.__ff.app; a.font.layer('O', a.master).paths = []; });
  await F(async (arr) => { await window.__ffx.IM.importOutlinesFile(new File([new Uint8Array(arr)], 'o.pdf')); }, Array.from(fs.readFileSync('/tmp/test-outlines.pdf'))); await sleep(150);
  r = await F(() => { const a = window.__ff.app; const L = a.font.layer('O', a.master); return L.paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length + '@' + P.pts.map((q) => q.a.join(',')).join(' ')); });
  ok(r.length === 3 && r[0] === 'c4@10,20 110,20 110,220 10,220' && /^c3@200,0 300,0 /.test(r[1]) && r[2].startsWith('o2'), 'PDF: Rechteck mit cm, Kurve, offene Linie (' + r.join(' | ') + ')');
  // Zwischenablage mit SVG-Code (wie Illustrator) → Strg+V
  await F(() => { const a = window.__ff.app; a.font.layer('O', a.master).paths = []; window.__ff.changed('layer'); });
  const clipOk = await F(async (s) => { Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => s, read: async () => [], writeText: async () => {} }, configurable: true }); return true; }, '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><polygon points="0,0 100,0 50,100"/></svg>');
  if (clipOk === true) { await F(() => window.__ff.runCmd('paste')); await sleep(200); r = await F(() => { const a = window.__ff.app; return a.font.layer('O', a.master).paths.map((P) => P.pts.length).join(','); }); ok(r === '3', 'Strg+V mit SVG-Code aus Illustrator fügt Pfad ein'); }
  else console.log('(Zwischenablage im Test nicht verfügbar: ' + clipOk + ')');
  await p.screenshot({ path: '/tmp/ffshots/im-svg.png' });
  // normales Einfügen geht weiter
  await F(() => { Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => 'hello', read: async () => [], writeText: async () => {} }, configurable: true }); });
  await F(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0', 'n:0:1', 'n:0:2']); window.__ff.runCmd('copy'); }); await sleep(50); await F(() => window.__ff.runCmd('paste')); await sleep(150);
  ok(await F(() => { const a = window.__ff.app; return a.font.layer('O', a.master).paths.length; }) === 2, 'Normales Kopieren/Einfügen von Pfaden geht weiter');
  ok(await F(() => (window.__ffx && document.querySelector('#menuPop')) ? true : false), 'Menüs da');
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
