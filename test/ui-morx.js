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
  /* weitere MIF-Typen: mit HarfBuzz (AAT-Formung, ohne GSUB) gegenprüfen */
  const H = (fn, texts) => JSON.parse(execFileSync('python3', ['-c', 'import sys,json,io\nfrom fontTools.ttLib import TTFont\nimport uharfbuzz as hb\nf=TTFont(sys.argv[1])\nfor t in ["GSUB","GPOS","GDEF"]:\n  if t in f: del f[t]\nb=io.BytesIO(); f.save(b)\nface=hb.Face(b.getvalue()); font=hb.Font(face)\nout={}\nfor s in json.loads(sys.argv[2]):\n  buf=hb.Buffer(); buf.add_str(s); buf.guess_segment_properties(); hb.shape(font,buf,{})\n  out[s]=" ".join(font.glyph_to_string(i.codepoint) for i in buf.glyph_infos)\nprint(json.dumps(out))', fn, JSON.stringify(texts)]).toString());
  const hdr = (t, d) => 'Type ' + t + '\nName Probe\nNamecode 16000\nSetting Probe\nSettingcode 16001\nDefault ' + (d || 'yes') + '\nOrientation HV\nForward yes\nExclusive yes\n\n';
  const expM = async (mif, n) => { const r = await p.evaluate((mif) => { const P = window.__ff.app.font.project; P.features = '# Prefix: morx\n' + mif + '\n'; P.customParams = []; window.__ff.changed('font'); const inst = P.instances.find((i) => i.name === 'Regular'); const r = window.__ff.exportFonts({ otf: true, instances: [inst] }); return { warn: r.warnings || [], data: Array.from(r.files[0].data) }; }, mif); const fn = '/tmp/morx' + n + '.otf'; fs.writeFileSync(fn, Buffer.from(r.data)); return { fn, warn: r.warn.filter((w) => /morx/.test(w)) }; };
  /* LigatureList */
  let m = await expM(hdr('LigatureList') + 'List\n\tm\tn n\n\tAdieresis\tA n n\n\th\tA n\n', 'L');
  let hres = H(m.fn, ['nn', 'Ann', 'Ana', 'nan', 'An ']); /* am Textende bildet HarfBuzz keine Ligatur (Core Text schon), darum mit Leerzeichen */
  ok(hres.nn === 'm' && hres.Ann === 'Adieresis' && hres.Ana === 'h a' && hres.nan === 'n a n' && hres['An '] === 'h space' && !m.warn.length, 'LigatureList (2 und 3 Teile, längste gewinnt): ' + JSON.stringify(hres) + m.warn.join(' '));
  /* Contextual: a nach h → a.sc */
  m = await expM(hdr('Contextual') + 'hh h\naa a\n\n          EOT OOB DEL EOL hh aa\nStartText 1   1   1   1   2  1\nStartLine 1   1   1   1   2  1\nsawh      1   1   2   1   2  3\n\n  GoTo      Mark? Advance? SubstMark SubstCurrent\n1 StartText no    yes      none      none\n2 sawh      no    yes      none      none\n3 StartText no    yes      none      tosc\n\ntosc\n  a a.sc\n', 'C');
  hres = H(m.fn, ['ha', 'na', 'haa']);
  ok(hres.ha === 'h a.sc' && hres.na === 'n a' && hres.haa === 'h a.sc a' && !m.warn.length, 'Contextual: ' + JSON.stringify(hres) + m.warn.join(' '));
  /* Insertion: nach h ein dieresis einfügen */
  m = await expM(hdr('Insertion') + 'hh h\n\n          EOT OOB DEL EOL hh\nStartText 1   1   1   1   2\nStartLine 1   1   1   1   2\n\n  GoTo      Mark? Advance? InsertMark InsertCurrent\n1 StartText no    yes      none       none\n2 StartText no    yes      none       dia\n\ndia\n\tIsKashidaLike yes\n\tInsertBefore no\n\tGlyphs dieresis\n', 'I');
  hres = H(m.fn, ['hn', 'nn']);
  ok(hres.hn === 'h dieresis n' && hres.nn === 'n n' && !m.warn.length, 'Insertion: ' + JSON.stringify(hres) + m.warn.join(' '));
  /* Rearrangement: n h → h n */
  m = await expM(hdr('Rearrangement') + 'nn n\nhh h\n\n          EOT OOB DEL EOL nn hh\nStartText 1   1   1   1   2  1\nStartLine 1   1   1   1   2  1\nsawn      1   1   1   1   2  3\n\n  GoTo      MarkFirst? MarkLast? Advance? Verb\n1 StartText no         no        yes      none\n2 sawn      yes        no        yes      none\n3 StartText no         yes       yes      Ax=>xA\n', 'R');
  hres = H(m.fn, ['nh', 'hn']);
  ok(hres.nh === 'h n' && hres.hn === 'h n' && !m.warn.length, 'Rearrangement: ' + JSON.stringify(hres) + m.warn.join(' '));
  /* Default no: nur mit Feature (AAT 16000/16001) */
  m = await expM(hdr('LigatureList', 'no') + 'List\n\tm\tn n\n', 'D');
  ok(H(m.fn, ['nn']).nn === 'n n', 'Default no: ohne Auswahl keine Ligatur');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
