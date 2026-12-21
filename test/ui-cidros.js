// Custom Parameter „ROS“: CID-keyed CFF (fontTools + OTS prüfen)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans.glyphs'), txt); await sleep(300);
  const exp = (cps, icps) => p.evaluate((cps, icps) => { const P = window.__ff.app.font.project; P.customParams = cps; const inst = P.instances.find((i) => i.name === 'Regular'); inst.customParams = icps || []; window.__ff.changed('font'); const r = window.__ff.exportFonts({ otf: true, instances: [inst] }); return { warn: r.warnings || [], data: Array.from(r.files[0].data) }; }, cps, icps);
  const py = (fn, code) => JSON.parse(execFileSync('python3', ['-c', 'import sys,json\nfrom fontTools.ttLib import TTFont\nf=TTFont(sys.argv[1])\n' + code, fn]).toString());
  const info = 'c=f["CFF "].cff; t=c.topDictIndex[0]\nprint(json.dumps({"cid":hasattr(t,"ROS"),"ros":list(t.ROS) if hasattr(t,"ROS") else None,"order":f.getGlyphOrder(),"post":f["post"].formatType,"n":len(t.CharStrings),"fd":len(t.FDArray) if hasattr(t,"FDArray") else 0,"bv":(t.FDArray[0].Private.BlueValues if hasattr(t,"FDArray") and hasattr(t.FDArray[0].Private,"BlueValues") else None),"w":f["hmtx"][f.getBestCmap()[0x6E]][0],"cmap":f.getBestCmap().get(0x6E)}))';
  let r = await exp([]); fs.writeFileSync('/tmp/cid0.otf', Buffer.from(r.data)); const a = py('/tmp/cid0.otf', info);
  ok(!a.cid, 'ohne ROS: namensbasierte CFF');
  r = await exp([{ name: 'ROS', value: 'Adobe-Identity-0' }]); fs.writeFileSync('/tmp/cid1.otf', Buffer.from(r.data)); const c = py('/tmp/cid1.otf', info);
  ok(c.cid && c.ros.join('|') === 'Adobe|Identity|0', 'ROS Adobe-Identity-0: ' + JSON.stringify(c.ros));
  ok(c.fd === 1 && c.n === a.n, 'FDArray mit 1 Font DICT, gleiche Glyphenzahl ' + c.n);
  ok(c.order[1] === 'cid00001' && c.post === 3, 'Glyphen als CIDs, post 3: ' + c.order.slice(0, 3).join(','));
  ok(JSON.stringify(c.bv) === JSON.stringify(py('/tmp/cid0.otf', 'print(json.dumps(f["CFF "].cff.topDictIndex[0].Private.BlueValues))')), 'Private DICT (Zonen) übernommen');
  ok(c.w === a.w && c.cmap === c.order[a.order.indexOf(a.cmap)] && c.cmap !== a.cmap, 'Breiten und cmap bleiben: ' + c.cmap);
  const san = execFileSync('python3', ['-c', 'import ots,sys\nr=ots.sanitize(sys.argv[1],"/tmp/cid1s.otf",capture_output=True)\nprint(r.returncode, r.stderr.decode()[:300])', '/tmp/cid1.otf']).toString().trim();
  ok(san.startsWith('0'), 'OTS prüft ohne Fehler: ' + san);
  /* CIDs aus Produktionsnamen cidNNNNN, Instanz-Parameter */
  await p.evaluate(() => { const g = window.__ff.app.font.glyph('n'); g.extra = Object.assign({}, g.extra, { productionName: 'cid01234' }); });
  r = await exp([], [{ name: 'ROS', value: 'Adobe-Japan1-7' }]); fs.writeFileSync('/tmp/cid2.otf', Buffer.from(r.data)); const d = py('/tmp/cid2.otf', info);
  ok(d.ros.join('|') === 'Adobe|Japan1|7' && d.order.includes('cid01234') && d.cmap === 'cid01234', 'Instanz-ROS Adobe-Japan1-7, n → CID 1234: ' + d.cmap);
  ok(execFileSync('python3', ['-c', 'import ots,sys\nprint(ots.sanitize(sys.argv[1],"/tmp/cid2s.otf",capture_output=True).returncode)', '/tmp/cid2.otf']).toString().trim() === '0', 'OTS auch mit Lücken in den CIDs');
  /* Mac-Namenseinträge */
  const nm = 'pl=sorted(set((n.platformID,n.nameID) for n in f["name"].names))\nm=lambda i:(f["name"].getName(i,1,0,0) and str(f["name"].getName(i,1,0,0)))\nprint(json.dumps({"mac":[x[1] for x in pl if x[0]==1],"m1":m(1),"m2":m(2),"m4":m(4)}))';
  r = await exp([], [{ name: 'Export Mac Name Table Entries', value: 0 }]); fs.writeFileSync('/tmp/mac0.otf', Buffer.from(r.data));
  ok(py('/tmp/mac0.otf', nm).mac.length === 0, 'Export Mac Name Table Entries 0 → keine Mac-Einträge');
  await p.evaluate(() => { const inst = window.__ff.app.font.project.instances.find((i) => i.name === 'Regular'); inst.customParams = [{ name: 'preferredSubfamilyName', value: 'Bold' }]; });
  r = await exp([{ name: 'Compatible name Table', value: 1 }], [{ name: 'preferredSubfamilyName', value: 'Bold' }]); fs.writeFileSync('/tmp/mac1.otf', Buffer.from(r.data)); const mc = py('/tmp/mac1.otf', nm);
  ok(/ Bold$/.test(mc.m1) && mc.m2 === 'Regular' && !mc.mac.includes(16) && !mc.mac.includes(17) && / Bold$/.test(mc.m4), 'Compatible name Table: ' + JSON.stringify(mc));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
