// Handbuch „Extending Glyphs“: Reporter-, Werkzeug-, Paletten- und Dateiformat-Erweiterungen (Python)
// Python: lokale Laufzeit, wenn /tmp/pyo/package existiert (npm pack pyodide), sonst Standard (Internet)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const http = require('http'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const PYO = '/tmp/pyo/package'; let srv = null, base = null;
if (fs.existsSync(PYO + '/pyodide.js')) { srv = http.createServer((q, r) => { const f = path.join(PYO, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { r.setHeader('Access-Control-Allow-Origin', '*'); if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': /\.m?js$/.test(f) ? 'text/javascript' : /\.wasm$/.test(f) ? 'application/wasm' : 'application/octet-stream' }); r.end(d); }); }).listen(8766); base = 'http://127.0.0.1:8766/'; }
const REP = `# MenuTitle: Box Reporter
from GlyphsApp.plugins import *
class BoxReporter(ReporterPlugin):
    def settings(self):
        self.menuName = 'Bounding Box'
    def foreground(self, layer):
        NSColor.colorWithRed_green_blue_alpha_(1, 0, 0, 1).set()
        p = NSBezierPath.bezierPathWithRect_(NSMakeRect(0, 0, layer.width, 700))
        p.setLineWidth_(4)
        p.stroke()
        self.drawTextAtPoint('w=%d' % layer.width, (10, 720), 14)
    def inactiveLayerForeground(self, layer):
        NSColor.blueColor().set()
        NSBezierPath.bezierPathWithOvalInRect_(NSMakeRect(0, 0, 50, 50)).fill()
`;
const TOOL = `from GlyphsApp.plugins import *
class DotTool(SelectTool):
    def settings(self):
        self.name = 'Dot Tool'
    def mouseUp(self, layer, x, y):
        a = GSAnchor('dot', (round(x), round(y)))
        layer.anchors.append(a)
`;
const PAL = `from GlyphsApp.plugins import *
class InfoPalette(PalettePlugin):
    buttons = [('w10', 'Width +10')]
    def settings(self):
        self.name = 'Glyph Facts'
    def update(self, layer):
        if layer is None:
            return 'no glyph'
        return '%s: %d paths' % (layer.parent.name, len(layer.paths))
    def buttonClicked(self, key, layer):
        if key == 'w10' and layer is not None:
            layer.width += 10
`;
const FMT = `from GlyphsApp.plugins import *
class NamesFormat(FileFormatPlugin):
    fileExtension = 'names'
    def settings(self):
        self.name = 'Glyph Name List'
    def export(self, font):
        return '\\n'.join(g.name for g in font.glyphs)
    def read(self, data, font):
        for n in data.split():
            if font.glyphs[n] is None:
                font.glyphs.append(GSGlyph(n))
`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1500, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  if (base) await F((u) => { window.__ff.app.settings.pyodideBase = u; }, base);
  await F((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await F(async (a) => { const s = window.__ffus.store; await s.write('Plugins', 'BoxReporter.py', a[0]); await s.write('Plugins', 'DotTool.py', a[1]); await s.write('Plugins', 'InfoPalette.py', a[2]); await s.write('Plugins', 'NamesFormat.py', a[3]); await window.__ffus.reloadScripts(true); }, [REP, TOOL, PAL, FMT]); await sleep(200);
  const cls = await F((c) => window.__ffus.pluginClasses(c), FMT); ok(cls.length === 1 && cls[0].base === 'FileFormatPlugin' && cls[0].menuName === 'Glyph Name List' && cls[0].ext === 'names' && cls[0].read, 'Dateiformat statisch erkannt ' + JSON.stringify(cls));
  const menu = await F(() => window.__ff.commands.filter((c) => /^(rep|fmtx|fmti):/.test(c.id)).map((c) => c.menu + ' › ' + c.label));
  ok(menu.includes('View › Show Bounding Box') && menu.includes('File › Export Glyph Name List…') && menu.includes('File › Import Glyph Name List…'), 'Menüeinträge: ' + menu.join(' | '));
  ok(await F(() => !!document.querySelector('#tools [data-tool^="plugtool_"]')), 'Werkzeug-Erweiterung am Ende der Werkzeugleiste');
  // Reporter
  await F(() => { window.__ff.openEdit(['A', 'n']); window.__ff.app.master = window.__ff.app.font.masters[0]; window.__ff.changed('view'); }); await sleep(200);
  const rid = await F(() => window.__ff.commands.find((c) => c.id.startsWith('rep:')).id);
  await F((id) => window.__ff.runCmd(id), rid);
  const okRep = await F(async () => { for (let i = 0; i < 120; i++) { const R = [...window.__ffPlugKinds.reporters.values()][0]; if (R && R.res) return R.res; await new Promise((r) => setTimeout(r, 500)); } return null; });
  ok(okRep && okRep.fg.some((d) => d.t === 'stroke' && d.c === 'rgba(255,0,0,1)') && okRep.fg.some((d) => d.t === 'text' && /^w=\d+/.test(d.s)), 'Reporter zeichnet Rahmen und Text: ' + JSON.stringify(okRep && okRep.fg.map((d) => d.t)));
  ok(okRep && okRep.in && okRep.in.n && okRep.in.n[1].length === 1, 'inactiveLayerForeground für die übrigen Glyphen');
  await sleep(300); await p.screenshot({ path: '/tmp/plugkinds.png' });
  const red = await (async () => { const a = await F(() => window.__ff.screenOf([0, 700])), z = await F(() => window.__ff.screenOf([300, 600])); const b64 = await p.screenshot({ encoding: 'base64', clip: { x: a[0] - 3, y: a[1] - 3, width: z[0] - a[0] + 6, height: z[1] - a[1] + 6 } });
    return F(async (src) => { const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 70 && d[i + 2] < 70) n++; return n; }, b64); })();
  ok(red > 100, 'rote Rahmenlinie im Bild (' + red + ' Pixel)');
  // Palette
  const pal = await F(async () => { for (let i = 0; i < 60; i++) { const P = [...window.__ffPlugKinds.palettes.values()][0]; if (P && P.text) return P.text; await new Promise((r) => setTimeout(r, 300)); } return null; });
  ok(/^A: \d+ paths$/.test(pal || ''), 'Palette zeigt update(): ' + pal);
  await sleep(200); ok(await F(() => /Glyph Facts/.test(document.getElementById('sidebar').textContent)), 'Paletten-Abschnitt „Glyph Facts“ in der Palette');
  const w0 = await F(() => window.__ff.app.font.layer('A', window.__ff.app.master).width);
  await F(() => document.querySelector('[data-plkey="w10"]').click()); await F(async () => { for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 200)); } });
  ok(await F(() => window.__ff.app.font.layer('A', window.__ff.app.master).width) === w0 + 10, 'Paletten-Knopf ändert die Breite (+10, mit Rückgängig)');
  // Werkzeug
  const tid = await F(() => document.querySelector('#tools [data-tool^="plugtool_"]').dataset.tool);
  await F((t) => window.__ff.setTool(t), tid); await sleep(100);
  const s = await F(() => window.__ff.screenOf([300, 300])); await p.mouse.click(s[0], s[1]);
  const anc = await F(async () => { for (let i = 0; i < 40; i++) { const L = window.__ff.app.font.layer('A', window.__ff.app.master); const a = L.anchors.find((x) => x.name === 'dot'); if (a) return [a.x, a.y]; await new Promise((r) => setTimeout(r, 250)); } return null; });
  ok(anc && Math.abs(anc[0] - 300) <= 2 && Math.abs(anc[1] - 300) <= 2, 'Werkzeug: Klick setzt Anker „dot“ ' + JSON.stringify(anc));
  // Dateiformat
  await F(() => { window.__dl = []; const o = URL.createObjectURL; window.__lastBlob = null; URL.createObjectURL = (bl) => { window.__lastBlob = bl; return o(bl); }; });
  const ex = await F(async () => { const P = window.__ffPlugKinds; const id = window.__ff.commands.find((c) => c.id.startsWith('fmtx:')).id; window.__ff.runCmd(id); for (let i = 0; i < 40; i++) { if (window.__lastBlob) return await window.__lastBlob.text(); await new Promise((r) => setTimeout(r, 250)); } return null; });
  ok(ex && ex.split('\n').includes('A') && ex.split('\n').includes('n'), 'Export Glyph Name List: ' + (ex || '').split('\n').length + ' Namen');
  const imp = await F(async () => { const P = window.__ffPlugKinds; const [f, c] = [...P.reporters.values()].length ? [null, null] : [null, null]; void f; void c; const cmd = window.__ff.commands.find((x) => x.id.startsWith('fmti:')); const file = new File(['zzneu yyneu'], 'x.names'); const id = cmd.id.slice(5); const fl = id.split(':'); void fl;
    const cl = window.__ffus.pluginClasses(await (await window.__ffus.store.list('Plugins')).find((x) => x.name === 'NamesFormat.py').code)[0]; const fo = (await window.__ffus.store.list('Plugins')).find((x) => x.name === 'NamesFormat.py');
    await P.importFormat(fo, cl, file); return [!!window.__ff.app.font.glyph('zzneu'), !!window.__ff.app.font.glyph('yyneu')]; });
  ok(imp && imp[0] && imp[1], 'Import Glyph Name List legt Glyphen an');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); if (srv) srv.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
