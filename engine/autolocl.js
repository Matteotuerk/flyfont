// Automatisches locl-Feature aus Glyphennamen mit Endung .loclXXX (wie Glyphs): i.loclTRK, Eng.loclNSM, periodcentered.loclCAT …
// Liefert Feature-Code (ohne „feature locl { }“) und die nötigen languagesystem-Einträge.
import { glyphInfo } from './names.js';

// Sprachen, die dieselben Formen brauchen (Glyphs fasst sie ebenso zusammen)
const ALSO = { TRK: ['AZE', 'CRT', 'KAZ', 'TAT'], ROM: ['MOL'], MOL: ['ROM'] };
const SCRIPT_TAG = { latin: 'latn', cyrillic: 'cyrl', greek: 'grek', arabic: 'arab', hebrew: 'hebr', devanagari: 'dev2', armenian: 'armn', georgian: 'geor' };

export function loclRules(names) {
  const has = new Set(names); const byLang = {}; // "latn|TRK" -> [[base, alt]]
  for (const n of names) {
    const m = /^(.+?)\.locl([A-Z]{2,3}|[A-Z]{3} ?)((?:\.[\w]+)*)$/.exec(n); if (!m) continue;
    const base = m[1] + (m[3] || ''), lang = m[2].trim(); if (!has.has(base)) continue;
    const info = glyphInfo(m[1]) || {}; const sc = SCRIPT_TAG[(info.script || 'latin')] || 'latn';
    for (const L of [lang, ...(ALSO[lang] || [])]) (byLang[sc + '|' + L] = byLang[sc + '|' + L] || []).push([base, n]);
  }
  return byLang;
}
export function loclCode(names) {
  const has = new Set(names); const byLang = loclRules(names); const keys = Object.keys(byLang).sort();
  if (!keys.length) return { code: '', langsys: [] };
  let code = '', curScript = null; const langsys = [];
  for (const k of keys) {
    const [sc, L] = k.split('|'); if (sc !== curScript) { code += 'script ' + sc + ';\n'; curScript = sc; }
    code += 'language ' + L + ';\n'; langsys.push([sc, L]);
    for (const [a, b] of byLang[k]) {
      // Katalanisch: Punkt in der Mitte nur zwischen zwei l (l·l), wie Glyphs
      if (L === 'CAT' && /^periodcentered(\.case)?$/.test(a)) {
        const l = a.endsWith('.case') ? 'L' : 'l'; const pair = [l, l === 'l' ? 'L' : 'l'].filter((x) => has.has(x));
        if (pair.length) { code += 'sub ' + l + ' ' + a + "' " + l + ' by ' + b + ';\n'; continue; }
      }
      code += 'sub ' + a + ' by ' + b + ';\n';
    }
  }
  return { code: code.trim(), langsys };
}
