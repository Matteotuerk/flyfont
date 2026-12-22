// Strang Features, Runde 4: UFO öffnen → Strg+S speichert zurück in die UFO, UFO 2 bleibt UFO 2 (C111)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate(() => {
    /* Ordner-Attrappe mit File System Access API-Form */
    class FH { constructor(n, t) { this.kind = 'file'; this.name = n; this.t = t; } async getFile() { const t = this.t; return { name: this.name, text: async () => t }; } async createWritable() { const me = this; let buf = ''; return { write: async (d) => { buf += typeof d === 'string' ? d : new TextDecoder().decode(d); }, close: async () => { me.t = buf; } }; } }
    class DH { constructor(n) { this.kind = 'directory'; this.name = n; this.c = new Map(); }
      async *entries() { for (const e of this.c) yield e; }
      async getDirectoryHandle(n, o) { if (!this.c.has(n)) { if (!o || !o.create) throw new Error('nf'); this.c.set(n, new DH(n)); } return this.c.get(n); }
      async getFileHandle(n, o) { if (!this.c.has(n)) { if (!o || !o.create) throw new Error('nf'); this.c.set(n, new FH(n, '')); } return this.c.get(n); }
      async removeEntry(n) { this.c.delete(n); } async queryPermission() { return 'granted'; } }
    const root = new DH('Test-Regular.ufo'); const add = (path, t) => { const parts = path.split('/'); let d = root; for (const q of parts.slice(0, -1)) { if (!d.c.has(q)) d.c.set(q, new DH(q)); d = d.c.get(q); } d.c.set(parts[parts.length - 1], new FH(parts[parts.length - 1], t)); };
    const pl = (body) => '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n' + body + '\n</plist>\n';
    add('metainfo.plist', pl('<dict><key>creator</key><string>test</string><key>formatVersion</key><integer>2</integer></dict>'));
    add('fontinfo.plist', pl('<dict><key>familyName</key><string>Test</string><key>styleName</key><string>Regular</string><key>unitsPerEm</key><integer>1000</integer><key>ascender</key><integer>750</integer><key>descender</key><integer>-250</integer><key>xHeight</key><integer>500</integer><key>capHeight</key><integer>700</integer></dict>'));
    add('glyphs/contents.plist', pl('<dict><key>A</key><string>A_.glif</string><key>B</key><string>B_.glif</string></dict>'));
    add('glyphs/A_.glif', '<?xml version="1.0" encoding="UTF-8"?>\n<glyph name="A" format="1"><advance width="600"/><unicode hex="0041"/><outline><contour><point x="300" y="700" type="move" name="top"/></contour><contour><point x="0" y="0" type="line"/><point x="300" y="700" type="line"/><point x="600" y="0" type="line"/></contour></outline></glyph>');
    add('glyphs/B_.glif', '<?xml version="1.0" encoding="UTF-8"?>\n<glyph name="B" format="1"><advance width="500"/><unicode hex="0042"/><outline><contour><point x="0" y="0" type="line"/><point x="0" y="700" type="line"/><point x="400" y="700" type="line"/><point x="400" y="0" type="line"/></contour></outline></glyph>');
    add('features.fea', 'include(extra.fea);'); add('extra.fea', 'feature liga { sub A B by A; } liga;');
    window.__ufoRoot = root; window.showDirectoryPicker = async () => root;
  });
  await p.evaluate(() => window.__ff.runCmd('importUFO')); await sleep(800);
  const s1 = await p.evaluate(() => { const f = window.__ff.app.font; const A = f.glyphs.find((g) => g.name === 'A'); const L = A.layers[f.masters[0].id] || A.layers[f.masters[0].name] || Object.values(A.layers)[0]; return { lk: Object.keys(A.layers), n: f.glyphs.length, anchors: (L.anchors || []).map((a) => a.name + '@' + a.x + ',' + a.y), paths: (L.paths || []).length }; });
  ok(s1.n === 2 && s1.anchors.join() === 'top@300,700' && s1.paths === 1, 'UFO 2 geöffnet, Anker aus Ein-Punkt-Kontur ' + JSON.stringify(s1));
  const inc = await p.evaluate(() => window.__ffInc.lookupInclude('./extra.fea'));
  ok(/feature liga/.test(inc || ''), 'include-Datei aus dem UFO-Ordner gefunden');
  /* ändern: B löschen, A-Breite 650, dann Strg+S */
  await p.evaluate(() => { const f = window.__ff.app.font; const A = f.glyphs.find((g) => g.name === 'A'); (A.layers[f.masters[0].id] || Object.values(A.layers)[0]).width = 650; f.glyphs.splice(f.glyphs.findIndex((g) => g.name === 'B'), 1); f.rev++; });
  await p.keyboard.down('Control'); await p.keyboard.press('s'); await p.keyboard.up('Control'); await sleep(800);
  const s2 = await p.evaluate(() => { const r = window.__ufoRoot; const g = r.c.get('glyphs'); return { top: [...r.c.keys()].sort(), glyphs: [...g.c.keys()].sort(), meta: r.c.get('metainfo.plist').t, a: g.c.get('A_.glif').t, dirty: window.__ff.app.savedRev === window.__ff.app.font.rev, fn: window.__ff.app.fileName }; });
  ok(/<integer>2<\/integer>/.test(s2.meta) && !s2.top.includes('layercontents.plist') && !s2.top.some((k) => /\.ufo$/.test(k)), 'Strg+S schreibt zurück in den UFO-Ordner, bleibt UFO 2 ' + s2.top.join(','));
  ok(/format="1"/.test(s2.a) && /width="650"/.test(s2.a) && /type="move" name="top"/.test(s2.a) && !/<anchor/.test(s2.a), 'GLIF 1 mit neuer Breite und Anker als Kontur');
  ok(s2.glyphs.join() === 'A_.glif,contents.plist' && s2.dirty, 'gelöschte Glyphe entfernt, Dokument gilt als gespeichert ' + s2.glyphs.join());
  /* C115: TrueType öffnen behält quadratische Kurven */
  const q = await p.evaluate(async (arr) => { await window.__ffx.IM.openFile(new File([new Uint8Array(arr)], 'Q.ttf')); await new Promise((r) => setTimeout(r, 400)); const f = window.__ff.app.font; let quad = 0, curves = 0; for (const g of f.glyphs) for (const L of Object.values(g.layers)) for (const P of L.paths || []) { if (P.pts.some((t) => t.l[0] !== t.a[0] || t.l[1] !== t.a[1])) { curves++; if (P.quad) quad++; } } return { quad, curves, txt: /,q[s)]/.test(window.__ff.glyphsText()) }; }, Array.from(require('fs').readFileSync('/tmp/GlyphsUnitTestSans-Thin.ttf')));
  ok(q.curves > 0 && q.quad === q.curves && q.txt, 'TTF bleibt quadratisch (Pfade quad, .glyphs mit qcurve) ' + JSON.stringify(q));
  /* C110: gespeicherte Reiter (DisplayStrings, im Paket UIState.plist) kommen beim Öffnen wieder */
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), require('fs').readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const t1 = await p.evaluate(() => ({ tabs: window.__ff.app.tabs.map((t) => (t.type === 'edit' ? t.text.join('') : t.type)), act: window.__ff.app.tab, dom: document.querySelectorAll('#tabs .tab, #tabBar .tab, .tabs .tab').length }));
  ok(t1.tabs.join('|') === 'font|A|hhhmmmnnnnnn' && t1.act === 0, 'Reiter aus DisplayStrings wiederhergestellt ' + JSON.stringify(t1));
  const t2 = await p.evaluate(() => { const P = window.__ffPkg; const files = P.packageFiles(window.__ff.glyphsText()); const ui = files.find((f) => f.name === 'UIState.plist'); const m = new Map(files.map((f) => ['X.glyphspackage/' + f.name, f.data.replace(/DisplayStrings = \([^)]*\);\n?/, '')])); m.set('X.glyphspackage/UIState.plist', '{\ndisplayStrings = (\n"/n/m/h",\nhn\n);\n}\n'); return P.openPackageFiles(m).then(() => ({ ui: !!ui, tabs: window.__ff.app.tabs.map((t) => (t.type === 'edit' ? t.text.join(',') : t.type)) })); });
  ok(t2.ui && t2.tabs.join('|') === 'font|n,m,h|h,n', 'Paket: Reiter aus UIState.plist ' + JSON.stringify(t2));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
