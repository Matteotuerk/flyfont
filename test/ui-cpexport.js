// Custom Parameters mit Wirkung beim Export: post, OS/2, name, meta, Layout, Hints, Private DICT (Prüfung mit fontTools)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const exp = (cps, mcp, opts) => p.evaluate((cps, mcp, opts) => { const a = window.__ff.app; const P = a.font.project;
    const sq = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((q) => ({ a: q, l: q, r: q }));
    for (const n of ['H', 'O']) { const L = a.font.layer(n, a.master); if (L) L.paths = [{ closed: true, pts: sq(50, 0, 80, 700) }, { closed: true, pts: sq(300, 0, 80, 700) }, { closed: true, pts: sq(140, 320, 150, 60) }]; }
    { const L = a.font.layer('l', a.master); if (L) L.paths = [{ closed: true, pts: sq(60, 0, 90, 720) }]; }
    P.features = 'feature smcp {\n sub H by O;\n} smcp;'; P.customParams = cps;
    if (P.masters.length) P.masters[0].customParams = mcp; else { P.masterParams = {}; P.masterParams[a.master] = mcp; }
    window.__ff.changed('font'); const r = window.__ff.exportFonts(opts); return r.files.map((f) => ({ name: f.name, data: Array.from(f.data) })); }, cps, mcp, opts);
  const dump = (files) => files.map((f, i) => { const fn = '/tmp/cpx' + i + '.' + f.name.split('.').pop(); fs.writeFileSync(fn, Buffer.from(f.data)); return fn; });
  const py = (fn, code) => JSON.parse(execFileSync('python3', ['-c', 'import sys,json\nfrom fontTools.ttLib import TTFont\nf=TTFont(sys.argv[1])\n' + code, fn]).toString());
  // Ohne Parameter: Normalfall
  let [f0] = dump(await exp([], [], { otf: true }));
  const n0 = py(f0, 'print(json.dumps({"fp":f["post"].isFixedPitch,"ws":f["OS/2"].fsSelection,"lay":[t for t in ("GSUB","GPOS","GDEF") if t in f],"ids":sorted(set(r.nameID for r in f["name"].names)),"meta":"meta" in f}))');
  ok(n0.fp === 0 && !(n0.ws & 256) && n0.lay.includes('GSUB') && n0.ids.includes(4) && !n0.meta, 'Normalfall: ' + JSON.stringify(n0));
  // Schrift-Parameter
  [f0] = dump(await exp([{ name: 'isFixedPitch', value: 1 }, { name: 'Has WWS Names', value: 1 }, { name: 'Prevent Name ID', value: ['18', '4'] }, { name: 'Export OpenType', value: 0 }, { name: 'meta Table', value: [{ tag: 'dlng', data: 'Latn, Cyrl' }, { tag: 'slng', data: 'Latn' }] }, { name: 'strikeoutSize', value: 77 }], [], { otf: true }));
  const n1 = py(f0, 'print(json.dumps({"fp":f["post"].isFixedPitch,"ws":f["OS/2"].fsSelection,"lay":[t for t in ("GSUB","GPOS","GDEF") if t in f],"ids":sorted(set(r.nameID for r in f["name"].names)),"meta":f["meta"].data if "meta" in f else None,"so":f["OS/2"].yStrikeoutSize}))');
  ok(n1.fp === 1, 'isFixedPitch → post');
  ok(!!(n1.ws & 256), 'Has WWS Names → fsSelection Bit 8');
  ok(!n1.ids.includes(4) && !n1.ids.includes(18) && n1.ids.includes(1), 'Prevent Name ID 4/18: ' + n1.ids);
  ok(n1.lay.length === 0, 'Export OpenType 0 → kein GSUB/GPOS/GDEF');
  ok(n1.meta && n1.meta.dlng === 'Latn, Cyrl' && n1.meta.slng === 'Latn', 'meta Table: ' + JSON.stringify(n1.meta));
  ok(n1.so === 77, 'strikeoutSize (Schrift) → OS/2');
  // Master-Parameter: Private DICT und Durchstreichen
  [f0] = dump(await exp([], [{ name: 'blueScale', value: '0.039625' }, { name: 'blueShift', value: 9 }, { name: 'blueFuzz', value: 2 }, { name: 'strikeoutPosition', value: 333 }], { otf: true }));
  const n2 = py(f0, 'pd=f["CFF "].cff.topDictIndex[0].Private\nprint(json.dumps({"bs":getattr(pd,"BlueScale",None),"sh":getattr(pd,"BlueShift",None),"fz":getattr(pd,"BlueFuzz",None),"bv":list(getattr(pd,"BlueValues",[])),"sp":f["OS/2"].yStrikeoutPosition}))');
  ok(Math.abs(n2.bs - 0.039625) < 1e-9 && n2.sh === 9 && n2.fz === 2 && n2.bv.length > 0, 'blueScale/Shift/Fuzz im Private DICT: ' + JSON.stringify(n2));
  ok(n2.sp === 333, 'strikeoutPosition (Master) → OS/2');
  /* Wieder öffnen: Zonen, Stämme und Blue-Parameter kommen zurück (PostScript-Hinting-Import) */
  const back = await p.evaluate(async (d) => { await window.__ffOpenFile(new File([new Uint8Array(d)], 'back.otf')); await new Promise((r) => setTimeout(r, 300)); const P = window.__ff.app.font.project; const m = P.masters[0]; return { z: m.zones, st: m.stemValues, sd: (P.stemDefs || []).map((x) => x.horizontal ? 'h' : 'v'), cp: m.customParams }; }, Array.from(fs.readFileSync(f0)));
  ok(back.z && back.z.xHeight === 20 && back.z.baseline === -20, 'Import: Zonen als Overshoots ' + JSON.stringify(back.z));
  ok(back.st && back.st.length >= 2 && back.sd.includes('h') && back.sd.includes('v'), 'Import: Stämme ' + JSON.stringify(back));
  ok((back.cp || []).some((c) => c.name === 'blueScale' && Math.abs(c.value - 0.039625) > 1e-9 || c.name === 'blueShift' && c.value === 9), 'Import: blueShift/blueScale als Master-Parameter ' + JSON.stringify(back.cp));
  // Export PostScript Hints aus
  [f0] = dump(await exp([{ name: 'Export PostScript Hints', value: 0 }], [], { otf: true }));
  const n3 = py(f0, 'pd=f["CFF "].cff.topDictIndex[0].Private\nprint(json.dumps({"bv":list(getattr(pd,"BlueValues",[]) or [])}))');
  ok(n3.bv.length === 0, 'Export PostScript Hints 0 → keine Zonen');
  // Post Table Type 3 im TTF, Webfont ohne Namen
  let fs3 = dump(await exp([{ name: 'Post Table Type', value: 3 }], [], { ttf: true }));
  ok(py(fs3[0], 'print(json.dumps(f["post"].formatType))') === 3, 'Post Table Type 3 → TTF post v3');
  fs3 = dump(await exp([{ name: 'Remove post names for webfonts', value: 1 }], [], { ttf: true, woff: true }));
  const tt = fs3.find((x) => x.endsWith('.ttf')), wf = fs3.find((x) => x.endsWith('.woff'));
  ok(py(tt, 'print(json.dumps(f["post"].formatType))') === 2 && py(wf, 'print(json.dumps(f["post"].formatType))') === 3, 'Webfont ohne Glyphennamen, TTF behält sie');
  // Schriftinfo: Parameter gelten als wirksam (kein „saved only“)
  await p.evaluate(() => window.__ff.runCmd('fontInfo')); await sleep(150);
  const saved = await p.evaluate(() => [...document.querySelectorAll('.cpName')].filter((x) => /saved only/.test(x.textContent)).map((x) => x.textContent));
  ok(!saved.some((t) => /isFixedPitch|Prevent Name ID|meta Table/.test(t)), 'kein „saved only“ bei den neuen Parametern: ' + saved.join('|'));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' '));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
