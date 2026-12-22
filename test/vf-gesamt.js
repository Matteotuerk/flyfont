// Variable-Font-Gesamttest: mehrere Achsen, Brace-/Bracket-Ebenen, Kerning, Features, Komponenten.
// Für jede Datei: VF und statische Instanzen exportieren, dann
//  1) fontTools: alle Tabellen lesbar, gvar/HVAR/fvar/STAT stimmig (/tmp/ttfa/v, pip fonttools),
//  2) je benannter Instanz: VF per instancer an der Stelle aufgelöst ↔ statische Instanz (Breiten, Umrisse),
//  3) Browser: Text mit font-variation-settings ↔ statische Instanz (Laufweite inkl. Kerning, Pixelvergleich).
// Aufruf: cd /tmp && node /home/user/flyfont/test/vf-gesamt.js [Datei.glyphs …]
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const PY = '/tmp/ttfa/v/bin/python'; const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
const FILES = process.argv.slice(2).length ? process.argv.slice(2) : ['GlyphsUnitTestSans3.glyphs', 'GlyphsFileFormatv3.glyphs', 'IntermediateLayer.glyphs', 'BracketTestFontKerning.glyphs', 'Playfair-v.glyphs', 'BraceCompositev3.glyphs'];
const OUT = '/tmp/ffshots/vfg'; fs.mkdirSync(OUT, { recursive: true });
const PYCHK = `
import json, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.boundsPen import BoundsPen
vf, statics = sys.argv[1], json.loads(sys.argv[2])
f = TTFont(vf); res = {'tables': sorted(f.keys()), 'errors': []}
for t in f.keys():
    try: f[t]
    except Exception as e: res['errors'].append(t + ': ' + str(e))
axes = f['fvar'].axes; res['axes'] = [a.axisTag for a in axes]
names = {i.subfamilyNameID: f['name'].getDebugName(i.subfamilyNameID) for i in f['fvar'].instances}
rvrn = set()
if 'GSUB' in f and getattr(f['GSUB'].table, 'FeatureVariations', None):
    for r in f['GSUB'].table.FeatureVariations.FeatureVariationRecord:
        for st in r.FeatureTableSubstitution.SubstitutionRecord:
            for li in st.Feature.LookupListIndex:
                for sub in f['GSUB'].table.LookupList.Lookup[li].SubTable:
                    m = getattr(sub, 'mapping', None) or getattr(getattr(sub, 'ExtSubTable', None), 'mapping', None) or {}
                    rvrn.update(m.keys()); rvrn.update(m.values())
res['rvrn'] = len(rvrn); res['inst'] = []
for inst in f['fvar'].instances:
    nm = names[inst.subfamilyNameID]
    if nm not in statics: continue
    I = instancer.instantiateVariableFont(TTFont(vf), dict(inst.coordinates))
    S = TTFont(statics[nm]); gsI, gsS = I.getGlyphSet(), S.getGlyphSet(); bad = []; n = 0
    for g in S.getGlyphOrder():
        if g not in gsI or g in rvrn or g.startswith('.'): continue
        n += 1; wI, wS = I['hmtx'][g][0], S['hmtx'][g][0]
        bI, bS = BoundsPen(gsI), BoundsPen(gsS); gsI[g].draw(bI); gsS[g].draw(bS)
        a, b = bI.bounds, bS.bounds
        if abs(wI - wS) > 1 or (a is None) != (b is None) or (a and any(abs(x - y) > 2 for x, y in zip(a, b))): bad.append([g, wI, wS, [round(x) for x in a] if a else None, [round(x) for x in b] if b else None])
    res['inst'].append({'name': nm, 'loc': dict(inst.coordinates), 'n': n, 'bad': bad[:6], 'nbad': len(bad)})
print(json.dumps(res))
`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1600, height: 900 } });
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  for (const file of FILES) {
    console.log('== ' + file);
    const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
    await p.evaluate((t) => window.__ff.openText(t, 'V.glyphs'), fs.readFileSync(D + file, 'utf8')); await sleep(300);
    /* zusätzlich Zwischenstellen: 8 feste Pseudo-Zufallsorte im Masterraum (nicht nur an benannten Instanzen prüfen) */
    const extra = await p.evaluate(() => { const pj = window.__ff.app.font.project; const ins = pj.instances || []; if (!ins.length) return 0; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const ml = pj.masters.map((m) => (m.locs && m.locs.length ? m.locs : [m.loc])); const nA = pj.axes.length; const lo = [], hi = []; for (let k = 0; k < nA; k++) { const v = ml.map((l) => +l[k]).filter(isFinite); lo.push(Math.min(...v)); hi.push(Math.max(...v)); }
      const base = ins.find((i) => i.type !== 'variable') || ins[0]; for (let n = 0; n < 8; n++) { const locs = lo.map((a, k) => Math.round(a + (hi[k] - a) * rnd())); const it = JSON.parse(JSON.stringify(base)); it.name = 'Between ' + (n + 1); it.loc = locs[0]; it.locs = locs; delete it.customParams; delete it.filters; it.exports = true; it.active = true; ins.push(it); }
      return 8; });
    if (extra) console.log('     + ' + extra + ' Zwischenstellen');
    const ex = await p.evaluate(() => { const a = window.__ff.app; const pj = a.font.project; let r; try { r = window.__ff.exportFonts({ variable: true }); } catch (e) { return { err: e.message }; }
      const insts = (pj.instances || []).filter((i) => i.type !== 'variable' && i.exports !== false && i.active !== false && !(i.customParams || []).some((c) => !c.disabled && /Filter$/.test(c.name)) && !(i.filters || []).length); /* Instanz-Filter gelten wie in Glyphs nur statisch */
      const st = insts.map((i) => { try { const s = window.__ff.exportFonts({ ttf: true, instances: [i] }); return { name: i.name, data: Array.from(s.files[0].data) }; } catch (e) { return { name: i.name, err: e.message }; } });
      return { vf: Array.from(r.files[0].data), warn: r.warnings || [], st, axes: pj.axes.length, masters: pj.masters.length,
        kern: Object.keys(pj.kerning || {}).length, fea: !!String(pj.features || '').trim(), sample: [...new Set(a.font.glyphs.filter((g) => g.unicode != null && g.unicode > 32 && g.unicode < 0xffff && g.export !== false).map((g) => String.fromCodePoint(g.unicode)))].slice(0, 40).join('') }; });
    if (!ex.err && !ex.st.length) { console.log('     übersprungen: keine Instanz ohne eigene Filter'); await p.close(); continue; }
    if (ex.err && /not compatible between the masters/.test(ex.err)) { console.log('übersprungen (wie Glyphs: inkompatible Glyphen verhindern Instanzen/VF): ' + ex.err.slice(0, 90)); await p.close(); continue; }
    if (ex.err) { chk(false, 'Export: ' + ex.err); await p.close(); continue; }
    const vfp = OUT + '/' + file.replace(/\.glyphs$/, '') + '-VF.ttf'; fs.writeFileSync(vfp, Buffer.from(ex.vf)); const statics = {};
    for (const s of ex.st) if (s.data) { const fp = OUT + '/' + file.replace(/\.glyphs$/, '') + '-' + s.name.replace(/\W+/g, '_') + '.ttf'; fs.writeFileSync(fp, Buffer.from(s.data)); statics[s.name] = fp; }
    console.log('     ' + ex.axes + ' Achse(n), ' + ex.masters + ' Master, ' + ex.st.length + ' Instanzen, Kerning-Master ' + ex.kern + (ex.fea ? ', Features' : ''));
    let r; try { r = JSON.parse(execFileSync(PY, ['-c', PYCHK, vfp, JSON.stringify(statics)], { maxBuffer: 1 << 26 }).toString()); } catch (e) { chk(false, 'fontTools-Prüfung: ' + String(e.stderr || e.message).slice(-400)); await p.close(); continue; }
    chk(!r.errors.length, 'fontTools liest alle Tabellen (' + r.tables.join(' ') + ') ' + r.errors.join(' | '));
    chk(['fvar', 'gvar', 'HVAR', 'STAT'].every((t) => r.tables.includes(t)), 'fvar/gvar/HVAR/STAT vorhanden, Achsen ' + r.axes.join(' '));
    const total = r.inst.reduce((a, x) => a + x.n, 0), bad = r.inst.reduce((a, x) => a + x.nbad, 0);
    for (const x of r.inst) if (x.nbad) console.log('     ' + x.name + ' ' + JSON.stringify(x.loc) + ': ' + x.nbad + '/' + x.n + ' ' + JSON.stringify(x.bad));
    chk(r.inst.length > 0 && bad === 0, 'VF an ' + r.inst.length + ' Instanzen = statische Instanz (' + total + ' Glyphen verglichen' + (r.rvrn ? ', ' + r.rvrn + ' Bracket-Glyphen über rvrn' : '') + ')');
    // Browser: Text mit font-variation-settings gegen die statische Instanz
    const cmp = await p.evaluate(async (vf, st, insts, sample) => {
      const load = async (n, d) => { const ff = new FontFace(n, new Uint8Array(d)); await ff.load(); document.fonts.add(ff); };
      await load('VFT', vf); const out = [];
      for (const s of st) { if (!s.data) continue; const nm = 'ST' + out.length; await load(nm, s.data); const it = insts.find((x) => x.name === s.name); if (!it) continue;
        const mk = (fam, fvs) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;font:80px ' + fam + ';white-space:pre;display:inline-block;background:#fff;color:#000;font-kerning:normal;line-height:1.3;' + (fvs ? 'font-variation-settings:' + fvs : ''); d.textContent = sample; document.body.appendChild(d); return d; };
        const a = mk('VFT', Object.entries(it.loc).map(([t, v]) => '"' + t + '" ' + v).join(',')), c = mk(nm, ''); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const wa = a.getBoundingClientRect().width, wc = c.getBoundingClientRect().width;
        const ras = (el) => { const cv = document.createElement('canvas'); const W = Math.ceil(Math.max(wa, wc)), H = 120; cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.font = '80px ' + el.style.fontFamily; x.textBaseline = 'alphabetic'; x.fillText(sample, 0, 90); return x.getImageData(0, 0, W, H).data; };
        a.remove(); c.remove();
        out.push({ name: s.name, wa, wc }); }
      return out; }, ex.vf, ex.st, r.inst.map((x) => ({ name: x.name, loc: x.loc })), ex.sample);
    const wbad = cmp.filter((x) => Math.abs(x.wa - x.wc) > 1.5);
    chk(cmp.length > 0 && !wbad.length, 'Browser: Laufweite mit Kerning gleich an ' + cmp.length + ' Stellen ' + wbad.map((x) => x.name + ' ' + x.wa.toFixed(1) + '≠' + x.wc.toFixed(1)).join(', '));
    // Pixelvergleich per Bildschirmfoto (VF mit font-variation-settings ↔ statisch)
    const px = [];
    for (const x of r.inst) { const s = ex.st.find((y) => y.name === x.name); if (!s || !s.data) continue;
      const shot = async (fam, fvs) => { await p.evaluate((fam, fvs, sample) => { document.querySelectorAll('.vfgT').forEach((e) => e.remove()); const d = document.createElement('div'); d.className = 'vfgT'; d.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;font:72px ' + fam + ';white-space:pre;background:#fff;color:#000;padding:10px;width:1580px;height:120px;overflow:hidden;' + (fvs ? 'font-variation-settings:' + fvs : ''); d.textContent = sample.slice(0, 22); document.body.appendChild(d); }, fam, fvs, ex.sample); await sleep(60); return p.screenshot({ clip: { x: 0, y: 0, width: 1600, height: 140 }, encoding: 'base64' }); };
      const famS = await p.evaluate(async (d, n) => { const ff = new FontFace(n, new Uint8Array(d)); await ff.load(); document.fonts.add(ff); return n; }, s.data, 'PX' + px.length);
      const A = await shot('VFT', Object.entries(x.loc).map(([t, v]) => '"' + t + '" ' + v).join(',')), B = await shot(famS, '');
      const diff = await p.evaluate(async (A, B) => { const img = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; }); const [a, b] = await Promise.all([img(A), img(B)]);
        const g = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; }; const da = g(a), db = g(b); let ink = 0, d = 0;
        for (let k = 0; k < da.length; k += 4) { const va = da[k], vb = db[k]; if (va < 128 || vb < 128) ink++; if (Math.abs(va - vb) > 96) d++; } return { ink, d }; }, A, B);
      px.push({ name: x.name, ...diff }); }
    await p.evaluate(() => document.querySelectorAll('.vfgT').forEach((e) => e.remove()));
    const pbad = px.filter((x) => x.d > x.ink * 0.02);
    chk(px.length > 0 && !pbad.length, 'Browser: Pixel gleich (≤ 2 % der Tinte) an ' + px.length + ' Stellen ' + (pbad.length ? 'abweichend: ' + pbad.map((x) => x.name + ' ' + JSON.stringify((r.inst.find((y) => y.name === x.name) || {}).loc) + ' ' + x.d + '/' + x.ink).join(', ') : ''));
    chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
    await p.close();
  }
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
