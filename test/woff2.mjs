// WOFF2 schreiben: mit fontTools zurücklesen (unkomprimiert und mit Brotli)
import fs from 'fs'; import { execFileSync } from 'child_process';
import { makeWOFF2 } from '../engine/woff2.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
for (const f of process.argv.slice(2)) {
  const sf = new Uint8Array(fs.readFileSync(f)); const w = makeWOFF2(sf); fs.writeFileSync('/tmp/t.woff2', w);
  let out = ''; try { out = execFileSync('python3', ['-I', '-c', 'import sys\nfrom fontTools.ttLib import TTFont\na=TTFont(sys.argv[1]);b=TTFont(sys.argv[2])\nbad=[t for t in a.keys() if t!="GlyphOrder" and a.getTableData(t)!=b.getTableData(t) and t!="head"]\nprint(len(a.keys()), "bad", bad)', f, '/tmp/t.woff2']).toString().trim(); } catch (e) { out = 'ERR ' + e.message; }
  ok(/ bad \[\]$/.test(out), f.split('/').pop() + ' → WOFF2 ' + w.length + ' B: ' + out);
}
process.exit(fails ? 1 : 0);
