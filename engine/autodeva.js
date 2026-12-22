// Automatische Devanagari-Features aus den Glyphennamen (wie Glyphs): Halbformen (k-deva), Reph (reph-deva),
// Rakar (rakar-deva), Akhand-Ligaturen (k_ssa-deva, j_nya-deva) und Konjunkte (k_ka-deva, k_ra-deva …).
// Liefert Regeln je Feature-Tag; das Zusammensetzen und die Sprachsysteme (dev2, deva) macht autoFeaCode.
export const DEVA_ORDER = ['nukt', 'akhn', 'rphf', 'rkrf', 'pref', 'blwf', 'half', 'vatu', 'cjct', 'pres', 'abvs', 'blws', 'psts', 'haln'];
const AKHAND = { k_ssa: ['ka', 'ssa'], j_nya: ['ja', 'nya'] };
const BELOW = new Set(['uMatra', 'uuMatra', 'rVocalicMatra', 'rrVocalicMatra', 'lVocalicMatra', 'llVocalicMatra']);
const ABOVE = new Set(['anusvara', 'candraBindu', 'eMatra', 'aiMatra', 'eCandraMatra', 'eShortMatra']);
const POST = new Set(['aaMatra', 'iiMatra', 'oMatra', 'auMatra', 'oCandraMatra', 'oShortMatra', 'visarga']);

// Grundname ohne Endung und ohne -deva: 'ka-deva.ss01' -> null (nur Grundglyphen), 'k_ssa-deva' -> 'k_ssa'

export function devaRules(names, SUF = '-deva', opts = {}) { if (typeof opts === 'function') opts = { geo: opts }; const geo = opts.geo; /* opts: rule (Filter, Keep UI-Font Bounding Box), geo (Bauteile, iMatra-Längen) */
  const core = (n) => (n.endsWith(SUF) && !n.includes('.') ? n.slice(0, -SUF.length) : null);
  const has = new Set(names); const D = (x) => x + SUF; const hasD = (x) => has.has(D(x));
  const out = {}; const add0 = (t, l) => { (out[t] = out[t] || []).push(l); };
  /* Haken für Custom Parameter (z. B. „Keep UI-Font Bounding Box“ bei Oriya, Filter-Strang): opts.rule(tag, zeile, SUF) → Zeile, null (weglassen) oder unverändert */
  const add = (t, l) => { const r = opts.rule ? opts.rule(t, l, SUF, opts) : l; if (r) add0(t, r); };
  if (!hasD('halant')) return out;
  const H = D('halant');
  // Halbform k-deva gehört zu ka-deva (Konsonant ohne inhärentes a); auch Nukta-Formen (qa-deva -> q-deva)
  const halfOf = {}; // Halbform-Kern -> voller Kern
  for (const n of names) { const c = core(n); if (!c || c.includes('_') || c.endsWith('a') || !/^[a-z]+[A-Za-z]*$/.test(c)) continue; if (hasD(c + 'a')) halfOf[c] = c + 'a'; }
  // nukt: Konsonant + Nukta -> vorkomponierte Nukta-Form (kaNukta-deva oder qa-deva …), wenn als Name vorhanden
  if (hasD('nukta')) for (const n of names) { const c = core(n); if (c && c.endsWith('Nukta') && hasD(c.slice(0, -5))) add('nukt', 'sub ' + D(c.slice(0, -5)) + ' ' + D('nukta') + ' by ' + n + ';'); }
  // akhn: k_ssa, j_nya aus Konsonant + Halant + Konsonant
  for (const [lig, [a, b]] of Object.entries(AKHAND)) if (hasD(lig) && hasD(a) && hasD(b)) add('akhn', 'sub ' + D(a) + ' ' + H + ' ' + D(b) + ' by ' + D(lig) + ';');
  // rphf: ra + halant am Silbenanfang -> reph
  if (hasD('reph') && hasD('ra')) add('rphf', 'sub ' + D('ra') + ' ' + H + ' by ' + D('reph') + ';');
  // blwf: halant + ra -> rakar (unten)
  if (hasD('rakar') && hasD('ra')) add('blwf', 'sub ' + H + ' ' + D('ra') + ' by ' + D('rakar') + ';');
  // half: Konsonant + Halant -> Halbform (auch Akhand-Halbformen k_ss-deva)
  for (const h of Object.keys(halfOf).sort()) add('half', 'sub ' + D(halfOf[h]) + ' ' + H + ' by ' + D(h) + ';');
  for (const [lig] of Object.entries(AKHAND)) { const hf = lig.slice(0, -1); if (hasD(hf) && hasD(lig)) add('half', 'sub ' + D(lig) + ' ' + H + ' by ' + D(hf) + ';'); }
  // rkrf/pres: Konsonant + Rakar -> k_ra-deva; Halbformen + voller Konsonant -> Konjunkt (k_ka-deva, s_t_ra-deva …)
  for (const n of names) { const c = core(n); if (!c || !c.includes('_') || AKHAND[c]) continue; const parts = c.split('_'); const last = parts[parts.length - 1], first = parts.slice(0, -1);
    if (!first.every((p) => hasD(p))) continue;
    /* Handbuch: Basis + Zeichen unten (ra_uMatra) → blws, Zeichen oben (reph_anusvara) → abvs, Zeichen rechts (ja_iiMatra) → psts */
    if (first.length === 1 && hasD(last) && BELOW.has(last)) { add('blws', 'sub ' + D(first[0]) + ' ' + D(last) + ' by ' + n + ';'); continue; }
    if (hasD(last) && ABOVE.has(last)) { add('abvs', 'sub ' + first.map(D).join(' ') + ' ' + D(last) + ' by ' + n + ';'); continue; }
    if (first.length === 1 && hasD(last) && POST.has(last)) { add('psts', 'sub ' + D(first[0]) + ' ' + D(last) + ' by ' + n + ';'); continue; }
    if (last === 'ra' && hasD('rakar')) { // Konsonant mit Rakar: k_ra = ka + rakar
      const full = first.length === 1 && halfOf[first[0]] ? halfOf[first[0]] : null;
      if (full && hasD(full)) add('vatu', 'sub ' + D(full) + ' ' + D('rakar') + ' by ' + n + ';'); /* vatu: Konsonant + Rakar (nach blwf) */
      if (full && hasD(full)) add('rkrf', 'sub ' + D(full) + ' ' + H + ' ' + D('ra') + ' by ' + n + ';'); // rkrf läuft vor blwf: Folge Konsonant + Halant + ra
      else if (first.length > 1) { const lf = first[first.length - 1]; const fl = halfOf[lf]; if (fl && hasD(fl)) add('pres', 'sub ' + first.slice(0, -1).map(D).join(' ') + ' ' + D(fl) + ' ' + D('rakar') + ' by ' + n + ';'); }
      continue; }
    if (hasD(last)) add('pres', 'sub ' + first.map(D).join(' ') + ' ' + D(last) + ' by ' + n + ';');
    if (hasD(last) && first.length === 1 && halfOf[first[0]] && hasD(halfOf[first[0]])) add('cjct', 'sub ' + D(halfOf[first[0]]) + ' ' + H + ' ' + D(last) + ' by ' + n + ';'); /* cjct: voller Konjunkt aus Konsonant + Halant + Konsonant */
  }
  /* pref: Vorbasisform aus Halant + ra, wenn eine Glyphe ra-deva.pref (bzw. raPref) existiert */
  for (const alt of [D('ra') + '.pref', D('raPref')]) if (has.has(alt) && hasD('ra')) { add('pref', 'sub ' + H + ' ' + D('ra') + ' by ' + alt + ';'); break; }
  // pres zuerst die längeren Folgen
  if (out.pres) out.pres.sort((a, b) => (a.startsWith('lookup') - b.startsWith('lookup')) || b.split(' ').length - a.split(' ').length); /* iMatra-Wahl (lookup) nach den Konjunkten */
  const im = geo ? imatraCode(names, SUF, geo) : ''; if (im) add('pres', im);
  return out;
}
/* Handbuch-Tutorial (Devanagari): Längen-Varianten iMatra-deva.001, .002 … mit Anker „imatra“. Für jeden Konsonanten
   und Konjunkt wird die Variante gewählt, deren Spitze (imatra-Anker) am besten zum top-Anker der folgenden Glyphe
   passt: Abstand = Breite der Variante + x des top-Ankers. geo(name) -> { width, anchors: { name: x } } */
export function imatraCode(names, SUF, geo) {
  const base = 'iMatra' + SUF; if (!names.includes(base)) return '';
  const vars = names.filter((n) => n === base || (n.startsWith(base + '.') && /^\d+$/.test(n.slice(base.length + 1))))
    .map((n) => { const g = geo(n); return g && g.anchors && g.anchors.imatra != null ? { n, reach: g.anchors.imatra - (g.width || 0) } : null; }).filter(Boolean);
  if (vars.length < 2 && !(vars.length === 1 && vars[0].n !== base)) return '';
  const skip = /Matra|^(halant|nukta|anusvara|candraBindu|visarga|reph|rakar|avagraha|danda|dbldanda|zero|one|two|three|four|five|six|seven|eight|nine|om|abbreviation)/;
  const by = {};
  for (const n of names) { if (!n.endsWith(SUF) || n.includes('.')) continue; const c = n.slice(0, -SUF.length); if (skip.test(c) || !/a$/.test(c)) continue;
    const g = geo(n); const top = g && g.anchors && g.anchors.top; if (top == null) continue;
    let best = null; for (const v of vars) { const d = Math.abs(v.reach - top); if (!best || d < best.d) best = { d, n: v.n }; }
    if (best && best.n !== base) (by[best.n] = by[best.n] || []).push(n); }
  const keys = Object.keys(by).sort(); if (!keys.length) return '';
  const id = 'pres_imatra' + SUF.replace(/\W/g, '');
  return 'lookup ' + id + ' {\n' + keys.map((v) => '  sub ' + base + "' [" + by[v].join(' ') + '] by ' + v + ';').join('\n') + '\n} ' + id + ';';
}
// Handbuch: dieselben Auslöser in den anderen südasiatischen Schriften (Bengali, Gurmukhi, Gujarati, Oriya, Tamil, Telugu, Kannada, Malayalam)
export const INDIC = [['-deva', 'dev2', 'deva'], ['-beng', 'bng2', 'beng'], ['-gurmukhi', 'gur2', 'guru'], ['-gujarati', 'gjr2', 'gujr'], ['-oriya', 'ory2', 'orya'], ['-tamil', 'tml2', 'taml'], ['-telugu', 'tel2', 'telu'], ['-kannada', 'knd2', 'knda'], ['-malayalam', 'mlm2', 'mlym']];
export function indicRules(names, opts = {}) {
  if (typeof opts === 'function') opts = { geo: opts };
  const out = {}; const langsys = [];
  for (const [suf, t2, t1] of INDIC) { if (!names.some((n) => n.endsWith(suf))) continue; const r = devaRules(names, suf, opts); if (!Object.keys(r).length) continue; langsys.push([t2, 'dflt'], [t1, 'dflt']); for (const t in r) (out[t] = out[t] || []).push(...r[t]); }
  if (out.pres) out.pres.sort((a, b) => (a.startsWith('lookup') - b.startsWith('lookup')) || b.split(' ').length - a.split(' ').length); /* iMatra-Wahl (lookup) nach den Konjunkten */
  return { rules: out, langsys };
}
