// Automatische Features: Ziffernsätze (.tf/.osf/.tosf), Hoch/Tief (superior/inferior), ordn, Petite Caps (.pc), aalt gruppiert
import { autoFeaCode } from '../engine/fontbuilder.js'; import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const names = 'A B N a b o O zero one two one.tf two.tf one.osf one.tosf two.tosf onesuperior twosuperior zeroinferior oneinferior ordfeminine ordmasculine numero A.pc a.pc b.pc f i f_i zero.zero one.numr one.dnom two.numr two.dnom fraction slash'.split(' ');
const r = autoFeaCode(names, ''); const R = (t) => (r.rules[t] || []).join('\n');
ok(/sub one\.tf by one\.tosf/.test(R('onum')) && /sub one\.osf by one\.tosf/.test(R('tnum')), 'tabellarische Mediävalziffern (.tosf) in onum und tnum');
ok(/sub one by onesuperior/.test(R('sups')) && /sub zero by zeroinferior/.test(R('subs')) && /sub zero by zeroinferior/.test(R('sinf')), 'sups/subs/sinf mit Unicode-Hoch-/Tiefziffern');
ok(/\[a A\]' by ordfeminine/.test(R('ordn')) && /N o by numero/.test(R('ordn')), 'ordn: 1a → 1ª, No → №');
ok(/sub a by a\.pc/.test(R('pcap')) && /sub A by A\.pc/.test(R('c2pc')) && /sub B by b\.pc/.test(R('c2pc')), 'Petite Caps: pcap + c2pc (auch über Kleinbuchstaben)');
ok(/sub one from \[[^\]]*one\.osf[^\]]*one\.tosf/.test(R("aalt")) && !/sub one\.tf/.test(R('aalt')), 'aalt fasst alle Ziffernformen beim Grundzeichen zusammen');
ok(/sub f i by f_i/.test(R('liga')) && /zero by zero\.zero/.test(R('zero')) && /FRAC_num/.test(R('frac')), 'liga, zero, frac weiterhin da');
let err = null; try { compileFeatures(r.code, { glyphNames: names }); } catch (e) { err = e.message; } ok(!err, 'Code kompiliert' + (err ? ': ' + err : ''));
process.exit(fails ? 1 : 0);
