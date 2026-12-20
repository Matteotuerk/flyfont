// Teilmenge der AFDKO-Feature-Syntax (wie im Glyphs-Feature-Fenster):
//   @Klasse = [a b c];
//   feature liga { sub f i by f_i; } liga;
//   sub a by a.ss01;   sub [a b] by [a.sc b.sc];   sub @lc by @sc;
//   sub f f i by f_f_i;   sub ffi by f f i;   sub a from [a.alt1 a.alt2];
//   pos A V -60;   pos @A @V -40;   (Kerning)
//   # Kommentare
import { normalizeName } from './names.js';

export function parseFea(text, glyphNames, warnings) {
  const subs = [], kerning = [];
  if (!text || !text.trim()) return { subs, kerning };
  const classes = {};
  const src = text.replace(/#[^\n]*/g, '');
  const tokName = (t) => { if (glyphNames.includes(t)) return t; const n = normalizeName(t); return n; };
  const expand = (tok) => {
    tok = tok.trim();
    if (tok.startsWith('@')) {
      if (!classes[tok]) { warnings.push('Feature-Code: Klasse ' + tok + ' unbekannt.'); return []; }
      return classes[tok];
    }
    if (tok.startsWith('[')) return tok.slice(1, -1).trim().split(/\s+/).filter(Boolean).flatMap(expand);
    return [tokName(tok)];
  };
  const tokens = (s) => s.match(/\[[^\]]*\]|@[\w.\-]+|[^\s\[\]]+/g) || [];
  const check = (list, where) => { const bad = list.filter((g) => !glyphNames.includes(g)); if (bad.length) warnings.push('Feature-Code (' + where + '): Glyph(en) fehlen: ' + bad.join(', ')); return !bad.length; };

  // Klassen
  for (const m of src.matchAll(/(@[\w.\-]+)\s*=\s*\[([^\]]*)\]\s*;/g)) {
    classes[m[1]] = m[2].trim().split(/\s+/).filter(Boolean).flatMap(expand);
  }
  // Feature-Blöcke
  const blocks = [...src.matchAll(/feature\s+(\w{4})\s*\{([\s\S]*?)\}\s*\1\s*;/g)];
  if (!blocks.length && /\b(sub|substitute|pos|position)\b/.test(src)) warnings.push('Feature-Code: Regeln müssen in „feature xxxx { … } xxxx;“ stehen.');
  for (const b of blocks) {
    const feature = b[1];
    for (let st of b[2].split(';')) {
      st = st.trim();
      if (!st || /^(script|language|lookupflag|lookup|languagesystem|include)\b/.test(st) || /^}/.test(st)) continue;
      let m;
      if ((m = st.match(/^(?:sub|substitute)\s+(.+?)\s+from\s+(.+)$/))) {
        const from = expand(m[1]), to = expand(m[2]);
        if (check(from.concat(to), feature)) subs.push({ feature, type: 'alternate', from, to });
      } else if ((m = st.match(/^(?:sub|substitute)\s+(.+?)\s+by\s+(.+)$/))) {
        if (m[1].includes("'")) { warnings.push('Feature-Code: Kontext-Regeln (mit \') werden noch nicht unterstützt: ' + st); continue; }
        const left = tokens(m[1]), right = tokens(m[2]);
        if (left.length === 1 && right.length === 1) {
          const from = expand(left[0]), to = expand(right[0]);
          if (to.length === 1 && from.length > 1) to.length = 0, from.forEach(() => to.push(expand(right[0])[0]));
          if (from.length !== to.length) { warnings.push('Feature-Code: ungleiche Klassen in „' + st + '“.'); continue; }
          if (check(from.concat(to), feature)) from.forEach((f, i) => subs.push({ feature, type: 'single', from: [f], to: [to[i]] }));
        } else if (left.length > 1 && right.length === 1) {
          const from = left.map((t) => expand(t)[0]), to = expand(right[0]);
          if (check(from.concat(to), feature)) subs.push({ feature, type: 'ligature', from, to });
        } else if (left.length === 1 && right.length > 1) {
          const from = expand(left[0]), to = right.map((t) => expand(t)[0]);
          if (check(from.concat(to), feature)) subs.push({ feature, type: 'multiple', from, to });
        } else warnings.push('Feature-Code: Regel nicht verstanden: ' + st);
      } else if ((m = st.match(/^(?:pos|position)\s+(\S+)\s+(\S+)\s+(-?\d+)$/))) {
        const conv = (t) => (t.startsWith('@') ? (classes[t] || []) : [tokName(t)]);
        for (const l of conv(m[1])) for (const r of conv(m[2])) kerning.push({ left: l, right: r, value: +m[3] });
      } else warnings.push('Feature-Code: Zeile nicht verstanden: ' + st);
    }
  }
  return { subs, kerning };
}
