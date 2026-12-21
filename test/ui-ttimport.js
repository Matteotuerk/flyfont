// Handbuch F88: TrueType-Hinting beim Öffnen einer TTF erhalten (fpgm/prep/cvt als Custom Parameters, beim Export wieder geschrieben)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const src = '/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf';
  await p.evaluate(async (arr, name) => { const f = new File([new Uint8Array(arr)], name); await window.__ffx.IM.openFile(f); }, Array.from(fs.readFileSync(src)), 'Carlito-Regular.ttf'); await sleep(500);
  const cps = await p.evaluate(() => (window.__ff.app.font.project.customParams || []).map((c) => [c.name, String(c.value).length]));
  chk(['fpgm Table Assembly', 'prep Table Assembly', 'cvt Table'].every((n) => cps.some((c) => c[0] === n && c[1] > 10)), 'fpgm/prep/cvt als Parameter ' + JSON.stringify(cps));
  const rt = await p.evaluate(() => { const T = window.__ffx.TTASM; const fp = window.__ff.app.font.project.customParams.find((c) => c.name === 'fpgm Table Assembly').value; return T.disassemble(T.assemble(fp)) === fp; });
  chk(rt, 'Listing → Bytes → Listing unverändert');
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const out = await p.evaluate(async () => { const opts = { ttf: true }; const res = window.__ff.exportFonts(opts); await window.__ffTTA.postExport(res, opts); return Array.from(res.files[0].data); }); fs.writeFileSync('/tmp/ffshots/ttimp.ttf', Buffer.from(out));
  const py = "from fontTools.ttLib import TTFont\nimport json\na=TTFont('" + src + "'); b=TTFont('/tmp/ffshots/ttimp.ttf')\nprint(json.dumps([len(b['fpgm'].program.getBytecode()) if 'fpgm' in b else 0, len(a['fpgm'].program.getBytecode()), list(b['cvt '].values[:5]) if 'cvt ' in b else None, list(a['cvt '].values[:5])]))";
  const r = JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString());
  chk(r[0] > 0 && Math.abs(r[0] - r[1]) < r[1] * 0.2 && JSON.stringify(r[2]) === JSON.stringify(r[3]), 'Export schreibt fpgm/cvt wieder ' + JSON.stringify(r));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
