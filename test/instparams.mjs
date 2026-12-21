// Instanz-Parameter: Features/Klassen/Präfixe/Reencode (engine/exportparams.js)
import { instanceProject, instanceOutput, effectiveInstance } from '../engine/exportparams.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const project = { features: '@Upper = [A B C];\n@Lower = [a b c];\n\nfeature liga {\nsub f i by fi;\n} liga;\n\nfeature smcp {\nsub a by a.sc;\n} smcp;\n', glyphSettings: { a: { unicode: '0061' }, 'a.ss01': {} }, customParams: [{ name: 'Remove Glyphs', value: ['x'] }] };
const inst = { name: 'Bold', customParams: [
  { name: 'Remove Features', value: ['liga'] }, { name: 'Replace Feature', value: 'smcp;\nsub b by b.sc;' }, { name: 'Add Feature', value: 'ss01; sub a by a.ss01;' },
  { name: 'Remove Classes', value: ['Lower'] }, { name: 'Replace Class', value: 'Upper; X Y' }, { name: 'Add Prefix', value: 'x; languagesystem DFLT dflt;' },
  { name: 'Reencode Glyphs', value: ['a.ss01=0061'] }, { name: 'Export Glyphs', value: ['A', 'a*'] }, { name: 'fileName', value: 'Eins.otf' }, { name: 'Webfont Formats', value: ['woff', 'woff2'] }, { name: 'Add Class', value: 'Off; q', disabled: true }] };
const pj = instanceProject(project, inst); const f = pj.features;
ok(!/feature liga/.test(f), 'liga entfernt'); ok(pj.removeFeatures.includes('liga'), 'liga auch nicht automatisch');
ok(/feature smcp \{\nsub b by b\.sc;\n\} smcp;/.test(f) && !/a\.sc/.test(f), 'smcp ersetzt');
ok(/feature ss01 \{\nsub a by a\.ss01;\n\} ss01;/.test(f), 'ss01 ergänzt');
ok(!/@Lower/.test(f) && /@Upper = \[X Y\];/.test(f) && !/\[A B C\]/.test(f), 'Klassen entfernt/ersetzt');
ok(f.startsWith('languagesystem DFLT dflt;'), 'Präfix vorne'); ok(!/@Off/.test(f), 'deaktivierter Parameter wirkt nicht');
ok(pj.glyphSettings['a.ss01'].unicode === '0061' && pj.glyphSettings.a.unicode === '' && project.glyphSettings.a.unicode === '0061', 'Reencode (Original bleibt unverändert)');
const ei = effectiveInstance(pj, inst, ['.notdef', 'space', 'A', 'B', 'a', 'a.ss01', 'x']);
ok(ei.removeGlyphs.split(' ').sort().join(' ') === 'B x', 'Export Glyphs + Remove Glyphs der Schrift: ' + ei.removeGlyphs);
const o = instanceOutput(inst); ok(o.fileName === 'Eins' && o.webFormats.join() === 'WOFF,WOFF2' && o.trueType === null, 'Ausgabe: ' + JSON.stringify(o));
ok(instanceProject(project, { name: 'X' }) === project, 'ohne Parameter unverändert');
process.exit(fails ? 1 : 0);
