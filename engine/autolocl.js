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
  /* Handbuch: eingebaute Auslöser ohne .locl-Endung */
  const put = (L, r, sc = 'latn') => { for (const X of [L, ...(ALSO[L] || [])]) { const k = sc + '|' + X; const arr = (byLang[k] = byLang[k] || []); if (!arr.some((e) => JSON.stringify(e) === JSON.stringify(r))) arr.push(r); } };
  const dotI = has.has('i.loclTRK') ? null : has.has('idotaccent') ? 'idotaccent' : has.has('i.TRK') ? 'i.TRK' : null;
  if (dotI && has.has('i')) put('TRK', ['i', dotI]); /* i → i mit Punkt (Großbuchstaben-İ bleibt Sache von case/upper) */
  for (const [com, ced] of [['Scommaaccent', 'Scedilla'], ['Tcommaaccent', 'Tcedilla'], ['scommaaccent', 'scedilla'], ['tcommaaccent', 'tcedilla']]) if (has.has(com) && has.has(ced) && !has.has(ced + '.loclROM')) put('ROM', [ced, com]);
  if (has.has('periodcentered')) { /* Katalanisch: l·l als Ligatur bzw. alte ŀ/Ŀ */
    for (const [l, lig, leg] of [['l', 'l_periodcentered_l.loclCAT', 'ldot'], ['L', 'L_periodcentered_L.loclCAT', 'Ldot']]) { if (!has.has(l)) continue;
      const pc = l === 'L' && has.has('periodcentered.case') ? 'periodcentered.case' : 'periodcentered';
      if (has.has(lig)) put('CAT', { raw: 'sub ' + l + ' ' + pc + ' ' + l + ' by ' + lig + ';' });
      else if (has.has(leg)) put('CAT', { raw: 'sub ' + l + "' " + pc + "' " + l + ' by ' + leg + ';' }); } }
  return byLang;
}
/* Eingebaute Auslöser (Handbuch, Feature locl): i-Punkt türkisch, Komma-Akzente rumänisch, katalanischer Mittelpunkt (Ldot), niederländisches IJ mit Akut, Urdu-Ziffern */
export function loclBuiltins(names) {
  const has = new Set(names); const out = {}; const add = (k, r) => { (out[k] = out[k] || []).push(r); };
  const trk = ['TRK', 'AZE', 'CRT', 'KAZ', 'TAT'];
  for (const alt of ['idotaccent', 'i.TRK']) if (has.has(alt) && has.has('i') && !has.has('i.loclTRK')) { for (const L of trk) add('latn|' + L, 'sub i by ' + alt + ';'); break; }
  for (const L of ['ROM', 'MOL']) for (const [c, a] of [['Scedilla', 'Scommaaccent'], ['Tcedilla', 'Tcommaaccent'], ['scedilla', 'scommaaccent'], ['tcedilla', 'tcommaaccent']]) if (has.has(c) && has.has(a) && !has.has(c + '.locl' + L)) add('latn|' + L, 'sub ' + c + ' by ' + a + ';');
  if (has.has('periodcentered')) { for (const [l, lig] of [['L', 'L_periodcentered_L.loclCAT'], ['l', 'l_periodcentered_l.loclCAT']]) if (has.has(l) && has.has(lig)) add('latn|CAT', 'sub ' + l + ' periodcentered ' + l + ' by ' + lig + ';');
    for (const [l, d] of [['L', 'Ldot'], ['l', 'ldot']]) if (has.has(l) && has.has(d) && !has.has(l + '_periodcentered_' + l + '.loclCAT')) add('latn|CAT', 'sub ' + l + ' periodcentered by ' + d + ';'); } /* Ligatur l+· → ldot (das folgende l bleibt) */
  for (const [I, J, lig, Ja] of [['Iacute', 'J', 'Iacute_J.loclNLD', 'Jacute'], ['iacute', 'j', 'iacute_j.loclNLD', 'jacute']]) { if (!has.has(I) || !has.has(J)) continue;
    if (has.has(lig)) add('latn|NLD', 'sub ' + I + ' ' + J + ' by ' + lig + ';'); else if (has.has(Ja)) add('latn|NLD', 'sub ' + I + ' ' + J + "' by " + Ja + ';'); }
  for (const n of names) { const m = /^(.+)\.urdu$/.exec(n); if (m && has.has(m[1])) add('arab|URD', 'sub ' + m[1] + ' by ' + n + ';'); }
  return out;
}
export function loclCode(names) {
  const has = new Set(names); const byLang = loclRules(names); const bi = loclBuiltins(names); const keys = [...new Set(Object.keys(byLang).concat(Object.keys(bi)))].sort();
  if (!keys.length) return { code: '', langsys: [] };
  let code = '', curScript = null; const langsys = [];
  for (const k of keys) {
    const [sc, L] = k.split('|'); if (sc !== curScript) { code += 'script ' + sc + ';\n'; curScript = sc; }
    code += 'language ' + L + ';\n'; langsys.push([sc, L]);
    const seen = new Set(); const emit = (r) => { if (!seen.has(r)) { seen.add(r); code += r + '\n'; } }; /* Filter- und Features-Strang erzeugen teils dieselben Regeln (CAT) */
    for (const r of bi[k] || []) emit(r);
    for (const e of byLang[k] || []) { if (e && e.raw) { emit(e.raw); continue; } const [a, b] = e;
      // Katalanisch: Punkt in der Mitte nur zwischen zwei l (l·l), wie Glyphs
      if (L === 'CAT' && /^periodcentered(\.case)?$/.test(a)) {
        const l = a.endsWith('.case') ? 'L' : 'l'; const pair = [l, l === 'l' ? 'L' : 'l'].filter((x) => has.has(x));
        if (pair.length) { emit('sub ' + l + ' ' + a + "' " + l + ' by ' + b + ';'); continue; }
      }
      emit('sub ' + a + ' by ' + b + ';');
    }
  }
  return { code: code.trim(), langsys };
}
