// Rechts-nach-links-Kerning (Handbuch KN14/D25): .glyphs kerningRTL lesen/schreiben, Export als <v 0 v 0> in eigenem Lookup, VF mit Variation
import fs from 'fs'; import { execFileSync } from 'child_process'; import * as GW from '../engine/fontbuilder.js'; import { Font, kernValue } from '../src/model.js'; import { readLayers, buildGlyphsText } from '../src/glyphsio.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const d = GW.parsePlist(fs.readFileSync(process.argv[2], 'utf8')); const P = GW.parseGlyphsFile(d); const f = Font.fromEngine(P); readLayers(d, f);
ok(!P.warnings.some((w) => /Rechts-nach-links/.test(w)), 'keine Warnung mehr beim Lesen');
const R = f.project.kerning.filter((k) => k.rtl); ok(R.length === 8, 'acht RTL-Paare gelesen (' + R.length + ')');
ok(R.some((k) => k.left === '@reh-ar' && k.right === '@hah-ar.init.swsh' && k.mv.Bold === -30), 'Gruppen-Paar mit eigenem Bold-Wert');
const d2 = GW.parsePlist(buildGlyphsText(f)); const mid = Object.keys(d2.kerningRTL || {})[0];
ok(d2.kerningRTL && d2.kerningRTL[mid]['@MMK_R_leftAlef']['@MMK_L_rightBet'] === -20 && !(d2.kerningLTR || {})[mid]?.['@MMK_R_leftAlef'], 'Schreiben: kerningRTL mit @MMK_R_/@MMK_L_, nicht in kerningLTR');
// Modell: Wert nur in RTL-Richtung
const g1 = f.glyphs.find((g) => g.leftGroup === 'reh-ar'), g2 = f.glyphs.find((g) => g.rightGroup === 'hah-ar.init.swsh');
if (g1 && g2) { ok(kernValue(f, g1.name, g2.name, 'Regular', true) === -50 && kernValue(f, g1.name, g2.name, 'Regular', false) === 0, 'kernValue: RTL-Paar wirkt nur in RTL (' + g1.name + ' ' + g2.name + ')'); }
else ok(false, 'Gruppen-Glyphen gefunden');
// Export: eigenes Lookup, Wert als XPlacement + XAdvance
const { project, raws } = f.toEngine(); const r = GW.buildFont(project, raws, { instance: { name: 'R', loc: project.masters[0].loc } });
fs.writeFileSync('/tmp/rtlk.otf', Buffer.from(r.otf));
let dump = ''; try { dump = execFileSync('python3', ['-c', `
from fontTools.ttLib import TTFont
f=TTFont('/tmp/rtlk.otf'); g=f['GPOS'].table; out=[]
for i,l in enumerate(g.LookupList.Lookup):
  for st in l.SubTable:
    if l.LookupType==2 and st.Format==1:
      for j,gn in enumerate(st.Coverage.glyphs):
        for pv in st.PairSet[j].PairValueRecord:
          v=pv.Value1; out.append('%s %s %s %s %d'%(gn,pv.SecondGlyph,getattr(v,'XPlacement',None),getattr(v,'XAdvance',None),st.ValueFormat1))
print('\\n'.join(out))`]).toString(); } catch (e) { dump = 'ERR ' + e.message; }
const line = dump.split('\n').find((l) => / -50 -50 5$/.test(l)); /* Exportnamen sind Produktionsnamen (uni0631 …) */
ok(line && / -50 -50 5$/.test(line), 'GPOS: ' + g1.name + ' ' + g2.name + ' als <-50 0 -50 0> (' + line + ')');
ok(dump.split('\n').filter((l) => / 5$/.test(l)).length === 6 && !dump.split('\n').some((l) => / -50 4$/.test(l)), 'RTL-Paare nur im RTL-Lookup (ValueFormat 5), keins als LTR (' + dump.trim().split('\n').join(' / ') + ')');
// Variabler Font: RTL-Paar mit eigenem Bold-Wert bekommt eine Variation
const vf = GW.buildVariableFont(project, raws, {}); fs.writeFileSync('/tmp/rtlk-vf.ttf', Buffer.from(vf.ttf));
let vd = ''; try { vd = execFileSync('python3', ['-c', `
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
f=TTFont('/tmp/rtlk-vf.ttf'); ax=f['fvar'].axes[0]
i=instantiateVariableFont(f,{ax.axisTag:ax.maxValue}); g=i['GPOS'].table
for l in g.LookupList.Lookup:
  for st in l.SubTable:
    if l.LookupType==2 and st.Format==1 and st.ValueFormat1&1:
      for j,gn in enumerate(st.Coverage.glyphs):
        for pv in st.PairSet[j].PairValueRecord: print(gn,pv.SecondGlyph,pv.Value1.XPlacement,pv.Value1.XAdvance)`]).toString(); } catch (e) { vd = 'ERR ' + e.message.slice(0, 300); }
ok(/uni0631 uni062D\.init\.swsh -30 -30/.test(vd), 'VF: am Bold-Ende −30/−30 (' + vd.trim().split('\n').join(' / ') + ')');
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
