// Master- und Instanz-Parameter überleben Laden + Speichern (Vergleich je Name, Reihenfolge egal)
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readLayers, readBackgrounds, readZones, readDims } from '../src/glyphsio.js';
let bad = 0;
const conv = new Set(['familyName', 'postscriptFontName', 'weightClass', 'widthClass']); // werden in Eigenschaften umgewandelt
const sig = (doc, k, key) => Object.fromEntries((doc[k] || []).filter((x) => x.type !== 'variable').map((x, i) => [key ? x[key] : i, (x.customParameters || []).map((c) => c.name).filter((n) => !conv.has(n)).sort().join('|')]));
for (const fp of process.argv.slice(2)) { const t = fs.readFileSync(fp, 'utf8'); const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); readZones(d, f); readDims(d, f);
  const out = GW.parsePlist(buildGlyphsText(f));
  const ai = sig(d, 'instances', 'name'), bi = sig(out, 'instances', 'name'), am = sig(d, 'fontMaster'), bm = sig(out, 'fontMaster');
  const diff = []; for (const n in ai) if (ai[n] !== bi[n]) diff.push('I ' + n + ': ' + ai[n] + ' → ' + bi[n]); for (const n in am) if (am[n] !== bm[n]) diff.push('M ' + n + ': ' + am[n] + ' → ' + bm[n]);
  { const nv = (doc) => JSON.stringify([(doc.numbers || []).map((x) => x.name), (doc.fontMaster || []).map((m) => (m.numberValues || []).map(Number))]); if (d.numbers && nv(d) !== nv(out)) diff.push('Numbers: ' + nv(d) + ' → ' + nv(out)); }
  if (diff.length) { bad++; console.log('DIFF', fp.split('/').pop(), diff.slice(0, 3).join(' ; ')); } }
console.log(bad ? 'FEHLER ' + bad + ' Dateien' : 'ok   alle Parameter erhalten');
process.exit(bad ? 1 : 0);
