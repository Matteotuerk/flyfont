// Ductus – Feature-Code vorbereiten wie in Glyphs 3:
//  #ifdef VARIABLE … #else … #endif (auch #ifndef): nur der passende Zweig bleibt (variable Schrift oder statische Instanz)
//  condition 400 < wght < 700; / condition wght > 600; / condition 600 < wght, wdth < 80;
//    In statischen Instanzen gelten die folgenden Regeln nur, wenn die Instanz im Bereich liegt;
//    in der variablen Schrift werden einfache Ersetzungen zu FeatureVariations (wie Bracket-Ebenen).
// Ausgeblendete Zeilen werden leer, damit Zeilennummern in Fehlermeldungen stimmen.

export function preprocessFea(code, opts = {}) {
  const defs = new Set(opts.variable ? ['VARIABLE'] : []); for (const d of opts.defines || []) defs.add(d);
  const stack = []; const active = () => stack.every((s) => s.on);
  return String(code || '').split('\n').map((l) => {
    const m = /^\s*#\s*(ifdef|ifndef|else|endif)\b\s*([\w.]*)/.exec(l);
    if (m) {
      if (m[1] === 'ifdef' || m[1] === 'ifndef') stack.push({ on: defs.has(m[2]) === (m[1] === 'ifdef') });
      else if (m[1] === 'else' && stack.length) stack[stack.length - 1].on = !stack[stack.length - 1].on;
      else if (m[1] === 'endif') stack.pop();
      return '';
    }
    return active() ? l : '';
  }).join('\n');
}

// „400 < wght < 700“, „wght > 600“, „600 < wght“, „wght <= 700“ → { tag, min, max }
export function parseCondition(txt) {
  const out = [];
  for (const part of String(txt).split(',')) {
    const s = part.trim(); if (!s) continue; let m;
    if ((m = /^(-?[\d.]+)\s*<=?\s*(\w{1,4})\s*<=?\s*(-?[\d.]+)$/.exec(s))) out.push({ tag: m[2], min: +m[1], max: +m[3] });
    else if ((m = /^(\w{1,4})\s*>=?\s*(-?[\d.]+)$/.exec(s)) || (m = /^(-?[\d.]+)\s*<=?\s*(\w{1,4})$/.exec(s))) { const tag = isNaN(+m[1]) ? m[1] : m[2]; const v = isNaN(+m[1]) ? +m[2] : +m[1]; out.push({ tag, min: v, max: Infinity }); }
    else if ((m = /^(\w{1,4})\s*<=?\s*(-?[\d.]+)$/.exec(s)) || (m = /^(-?[\d.]+)\s*>=?\s*(\w{1,4})$/.exec(s))) { const tag = isNaN(+m[1]) ? m[1] : m[2]; const v = isNaN(+m[1]) ? +m[2] : +m[1]; out.push({ tag, min: -Infinity, max: v }); }
    else return null;
  }
  return out.length ? out : null;
}
const inRange = (conds, loc) => conds.every((c) => { const v = loc[c.tag]; return v === undefined || (v >= c.min && v <= c.max); });

// Bedingte Abschnitte behandeln. loc: { wght: 700, … } für statische Instanzen; variable: true für die variable Schrift.
// Ergebnis: { code, blocks: [{ conds, subs: [[von, nach], …], feature }] }
export function applyConditions(code, opts = {}) {
  const lines = String(code || '').split('\n'); const blocks = []; let feat = null, cond = null, depth = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; const t = l.replace(/#.*/, '');
    const fm = /^\s*feature\s+(\w{4})\s*\{/.exec(t); if (fm) { feat = fm[1]; cond = null; depth = 0; }
    if (feat) { depth += (t.match(/\{/g) || []).length - (t.match(/\}/g) || []).length; if (new RegExp('^\\s*\\}\\s*' + feat + '\\s*;').test(t) || depth <= 0 && /\}/.test(t)) { feat = null; cond = null; continue; } }
    const cm = /^\s*condition\s+([^;]+);/.exec(t);
    if (cm) { const c = parseCondition(cm[1]); cond = c ? { conds: c, subs: [], feature: feat } : null; if (cond && opts.variable) blocks.push(cond); lines[i] = ''; continue; }
    if (!cond) continue;
    if (opts.variable) { const sm = /^\s*(?:sub|substitute)\s+([\w.\-]+)\s+by\s+([\w.\-]+)\s*;\s*$/.exec(t); if (sm) cond.subs.push([sm[1].replace(/^\\/, ''), sm[2].replace(/^\\/, '')]); if (/\S/.test(t) && !/^\s*[{}]/.test(t)) lines[i] = ''; }
    else if (!inRange(cond.conds, opts.loc || {})) { if (/\S/.test(t) && !/^\s*\}/.test(t)) lines[i] = ''; }
  }
  return { code: lines.join('\n'), blocks: blocks.filter((b) => b.subs.length) };
}
// Zum Prüfen: statische Fassung und – wenn es #ifdef gibt – auch die variable (Fehler aus beiden zählen)
export function feaVariants(code) {
  const st = applyConditions(preprocessFea(code), {}).code; if (!/^\s*#\s*if(n?def)\b/m.test(code || '')) return [st];
  return [st, applyConditions(preprocessFea(code, { variable: true }), {}).code];
}
