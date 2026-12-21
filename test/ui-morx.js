// AAT: Präfix „morx“ (MIF, Noncontextual) → morx-Tabelle; „Export AAT“ 0 schaltet ab; OpenType-Code bleibt gültig
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans3.glyphs'), txt); await sleep(300);
  const MIF = 'Type\t\tNoncontextual\nName\t\tLower Case\nNamecode\t37\nSetting\t\tSmall Caps\nSettingcode\t1\nDefault\t\tno\nOrientation\tHV\nForward\t\tyes\nExclusive\tyes\n\na\ta.sc\n';
  const exp = (cps, ttf) => p.evaluate((MIF, cps, ttf) => { const P = window.__ff.app.font.project; P.features = 'languagesystem DFLT dflt;\n\n# Prefix: morx\n' + MIF + '\nfeature smcp {\nsub a by a.sc;\n} smcp;\n'; P.customParams = cps; window.__ff.changed('font'); const inst = P.instances.find((i) => i.name === 'Regular'); const r = window.__ff.exportFonts(ttf ? { ttf: true, instances: [inst] } : { otf: true, instances: [inst] }); return { warn: r.warnings || [], data: Array.from(r.files[0].data) }; }, MIF, cps, ttf);
  const py = (fn, code) => JSON.parse(execFileSync('python3', ['-c', 'import sys,json\nfrom fontTools.ttLib import TTFont\nf=TTFont(sys.argv[1])\n' + code, fn]).toString());
  const q = 'has="morx" in f\nout={"morx":has,"smcp":any(r.FeatureTag=="smcp" for r in f["GSUB"].table.FeatureList.FeatureRecord) if "GSUB" in f else False}\nif has:\n  ch=f["morx"].table.MorphChain[0]\n  st=ch.MorphSubtable[0]\n  out["map"]=dict(st.SubStruct.Substitution)\n  out["feat"]=[(x.FeatureType,x.FeatureSetting) for x in ch.MorphFeature]\n  out["def"]=ch.DefaultFlags\nprint(json.dumps(out))';
  let r = await exp([]); fs.writeFileSync('/tmp/morx.otf', Buffer.from(r.data)); const a = py('/tmp/morx.otf', q);
  ok(a.morx && a.map && a.map.a === 'a.sc', 'morx Noncontextual a → a.sc: ' + JSON.stringify(a.map));
  ok(a.smcp, 'OpenType-Code daneben weiter gültig (smcp)');
  ok(JSON.stringify(a.feat) === JSON.stringify([[0, 1], [37, 1]]) && a.def === 0, 'Feature-Einträge sortiert, Default no: ' + JSON.stringify(a.feat));
  ok(!r.warn.some((w) => /morx/.test(w)), 'keine morx-Warnung');
  r = await exp([], true); fs.writeFileSync('/tmp/morx.ttf', Buffer.from(r.data)); ok(py('/tmp/morx.ttf', q).morx, 'auch im TTF');
  r = await exp([{ name: 'Export AAT', value: 0 }]); fs.writeFileSync('/tmp/morx0.otf', Buffer.from(r.data)); const c = py('/tmp/morx0.otf', q);
  ok(!c.morx && c.smcp, 'Export AAT 0 → reines OpenType');
  ok(await p.evaluate(() => /# Prefix: morx/.test(window.__ff.app.font.project.features)), 'Präfix bleibt in der Datei erhalten');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
