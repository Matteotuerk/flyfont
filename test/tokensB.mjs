// Handbuch Text-Tokens: versionString/buildNumber = Programm, Key-Paths auf Instanz/Schrift
import { expandTextTokens } from '../engine/exportparams.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const pj = { familyName: 'Fam', version: '2.005', masters: [{ name: 'R', loc: 400 }], axes: [{ name: 'Weight', tag: 'wght' }], designer: 'X' };
const inst = { name: 'Bold', weightClass: 700, loc: 700 };
ok(expandTextTokens('{{{versionString}}}', pj, { instance: inst }) !== 'Version 2.005', 'versionString = Programmversion, nicht Schriftversion');
ok(/^\d+$/.test(expandTextTokens('{{{buildNumber}}}', pj, {})), 'buildNumber ist eine Zahl');
ok(expandTextTokens('{{{weightClass}}}', pj, { instance: inst }) === '700', 'Key-Path auf Instanz: weightClass');
ok(expandTextTokens('{{{axes.0.name}}}', pj, { instance: inst }) === 'Weight', 'Key-Path mit Index: axes.0.name');
ok(expandTextTokens('{{{font.familyName}}} {{{instance.name}}}', pj, { instance: inst }) === 'Fam Bold', 'font./instance.-Präfix');
ok(expandTextTokens('{{{gibts.nicht}}}', pj, {}) === '{{{gibts.nicht}}}', 'Unbekanntes bleibt stehen');
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
