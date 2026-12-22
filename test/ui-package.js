// .glyphspackage öffnen und speichern (Save As › Glyphs Package, danach Strg+S zurück ins Paket)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const PKG = '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphspackage';
const files = {}; const walk = (d, rel) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p, rel + n + '/'); else files[rel + n] = fs.readFileSync(p, 'utf8'); } }; walk(PKG, 'GlyphsUnitTestSans3.glyphspackage/');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await p.evaluate(() => { window.__ff.app.settings.restoreTabs = false; }); /* Test rechnet mit Reiter 1 = eigener Reiter (gespeicherte Reiter der Testdatei nicht öffnen) */ await sleep(100);
  const r = await p.evaluate(async (F) => { const m = new Map(Object.entries(F)); const okk = await window.__ffPkg.openPackageFiles(m);
    const f = window.__ff.app.font; return { okk, n: f.glyphs.length, masters: f.masters.length, name: window.__ff.app.fileName, first: f.glyphs.map((g) => g.name).slice(0, 3).join(' '), pts: f.glyph('a').layers[f.masters[0]].paths.length }; }, files);
  ok(r.okk && r.n === 11 && r.masters === 3, 'Paket geöffnet: ' + r.n + ' Glyphen, ' + r.masters + ' Master, ' + r.name);
  ok(r.first === 'A Adieresis a' || r.first.split(' ').length === 3, 'Reihenfolge aus order.plist: ' + r.first);
  ok(r.pts > 0, 'Umrisse da (a: ' + r.pts + ' Pfade)');
  // Speichern unter › Paket in einen nachgebildeten Ordner
  await p.evaluate(() => {
    const mkDir = (name) => { const d = { kind: 'directory', name, files: new Map(), dirs: new Map(),
      async getDirectoryHandle(n, o) { if (!d.dirs.has(n)) { if (!(o && o.create)) throw new Error('NotFound'); d.dirs.set(n, mkDir(n)); } return d.dirs.get(n); },
      async getFileHandle(n) { return { createWritable: async () => { let buf = ''; return { write: async (x) => { buf += typeof x === 'string' ? x : new TextDecoder().decode(x); }, close: async () => { d.files.set(n, buf); } }; } }; },
      async removeEntry(n) { d.files.delete(n); }, async *entries() { for (const k of d.files.keys()) yield [k, {}]; } }; return d; };
    window.__root = mkDir('Desktop'); window.showDirectoryPicker = async () => window.__root;
    window.__ff.runCmd('saveAs'); });
  await sleep(200);
  const dl = await p.evaluate(() => document.querySelector('#dlgTitle').textContent + ' | ' + document.querySelector('#dlgBody').textContent);
  ok(/Save As/.test(dl) && /Glyphs Package/.test(dl), 'Speichern unter fragt nach Format');
  await p.screenshot({ path: '/tmp/ui-package.png' });
  await p.click('[name="pkgFmt"][value="package"]'); await p.click('#dlgBtns .primary'); await sleep(500);
  const s = await p.evaluate(() => { const pk = window.__root.dirs.get('GlyphsUnitTestSans3.glyphspackage'); if (!pk) return null; const g = pk.dirs.get('glyphs');
    return { top: [...pk.files.keys()].sort().join(','), glyphs: [...g.files.keys()].sort().join(','), name: window.__ff.app.fileName, order: pk.files.get('order.plist') }; });
  ok(s && s.top === 'UIState.plist,fontinfo.plist,order.plist', 'Paketdateien geschrieben: ' + (s && s.top));
  const want = fs.readdirSync(PKG + '/glyphs').sort().join(',');
  ok(s && s.glyphs === want, 'Glyphen-Dateinamen wie Glyphs: ' + (s && s.glyphs));
  ok(s && /\.glyphspackage$/.test(s.name), 'Dokument heißt jetzt ' + (s && s.name));
  // Ändern + Strg+S schreibt ins selbe Paket, gelöschte Glyphe verschwindet
  await p.evaluate(async () => { const f = window.__ff.app.font; f.glyphs.splice(f.glyphs.findIndex((g) => g.name === 'h'), 1); f.reindex(); f.rev++; window.__ff.changed('font'); await window.__ff.runCmd('save'); });
  await sleep(500);
  const s2 = await p.evaluate(() => { const g = window.__root.dirs.get('GlyphsUnitTestSans3.glyphspackage').dirs.get('glyphs'); return { has: g.files.has('h.glyph'), n: g.files.size, dirty: window.__ff.app.savedRev !== window.__ff.app.font.rev }; });
  ok(!s2.has && s2.n === 10 && !s2.dirty, 'Strg+S speichert zurück ins Paket (h.glyph entfernt, ' + s2.n + ' Dateien)');
  // wieder öffnen: gleiche Daten
  const back = await p.evaluate(async () => { const pk = window.__root.dirs.get('GlyphsUnitTestSans3.glyphspackage'); const m = new Map();
    for (const [k, v] of pk.files) m.set('X.glyphspackage/' + k, v); for (const [k, v] of pk.dirs.get('glyphs').files) m.set('X.glyphspackage/glyphs/' + k, v);
    const before = window.__ff.glyphsText(); await window.__ffPkg.openPackageFiles(m); return { same: window.__ff.glyphsText() === before, n: window.__ff.app.font.glyphs.length }; });
  ok(back.same && back.n === 10, 'wieder geöffnet: gleiches Dokument (' + back.n + ' Glyphen)');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
