// Filter-Ausdrücke wie in Glyphs (Metriken, Stämme: „case == 3“, „category == "Letter" AND name BEGINSWITH "a"“)
// Unterstützt: == = != <> < > <= >=, BEGINSWITH ENDSWITH CONTAINS LIKE MATCHES IN {…}, AND/&& OR/|| NOT/!, Klammern, [c] für Groß/Klein egal.
const CASES = { '': 0, upper: 1, lower: 2, smallCaps: 3, minor: 4 };
function lex(src) {
  const t = []; let i = 0; const s = String(src || '');
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"' || c === "'") { let j = i + 1, v = ''; while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; v += s[j++]; } t.push({ k: 'str', v }); i = j + 1; continue; }
    const two = s.slice(i, i + 2);
    if (['==', '!=', '<>', '<=', '>=', '&&', '||'].includes(two)) { t.push({ k: 'op', v: two }); i += 2; continue; }
    if ('=<>!(){},'.includes(c)) { t.push({ k: 'op', v: c }); i++; continue; }
    const m = /^[A-Za-z_$][\w.$]*(\[[cdn]+\])?|^-?\d+(\.\d+)?/.exec(s.slice(i)); if (!m) throw new Error('Unexpected “' + c + '”');
    const w = m[0]; i += w.length;
    if (/^-?\d/.test(w)) t.push({ k: 'num', v: +w }); else t.push({ k: 'id', v: w });
  }
  return t;
}
export function parsePredicate(src) {
  const T = lex(src); let i = 0; const peek = () => T[i]; const kw = (w) => T[i] && T[i].k === 'id' && T[i].v.toUpperCase().replace(/\[.*$/, '') === w;
  const or = () => { let a = and(); while (kw('OR') || (peek() && peek().v === '||')) { i++; const b = and(); const x = a; a = (g) => x(g) || b(g); } return a; };
  const and = () => { let a = not(); while (kw('AND') || (peek() && peek().v === '&&')) { i++; const b = not(); const x = a; a = (g) => x(g) && b(g); } return a; };
  const not = () => { if (kw('NOT') || (peek() && peek().v === '!')) { i++; const a = not(); return (g) => !a(g); } return prim(); };
  const value = () => {
    const t = T[i++]; if (!t) throw new Error('Value missing');
    if (t.k === 'op' && t.v === '{') { const l = []; while (T[i] && T[i].v !== '}') { if (T[i].v === ',') { i++; continue; } l.push(value()); } i++; return l; }
    if (t.k === 'op') throw new Error('Value expected instead of “' + t.v + '”');
    if (t.k === 'id' && /^(true|yes)$/i.test(t.v)) return true; if (t.k === 'id' && /^(false|no)$/i.test(t.v)) return false;
    return t.v;
  };
  const prim = () => {
    if (peek() && peek().v === '(') { i++; const a = or(); if (!peek() || peek().v !== ')') throw new Error('“)” missing'); i++; return a; }
    const id = T[i++]; if (!id || id.k !== 'id') throw new Error('Property name expected');
    const opT = T[i++]; if (!opT) throw new Error('Operator missing after ' + id.v);
    let op = opT.v; const flags = /\[([cdn]+)\]$/.exec(op) ? /\[([cdn]+)\]$/.exec(op)[1] : ''; op = String(op).toUpperCase().replace(/\[.*$/, '');
    const v = value(); const key = id.v; const ci = flags.includes('c');
    const norm = (x) => (ci && typeof x === 'string' ? x.toLowerCase() : x);
    return (g) => {
      let a = g(key); if (key === 'case' && typeof a === 'string' && (typeof v === 'number' || (Array.isArray(v) && v.some((q) => typeof q === 'number')))) a = CASES[a] ?? 0;
      const A = norm(a), V = Array.isArray(v) ? v.map(norm) : norm(v);
      switch (op) {
        case '==': case '=': return A == V; /* eslint-disable-line eqeqeq */
        case '!=': case '<>': return A != V; /* eslint-disable-line eqeqeq */
        case '<': return +A < +V; case '>': return +A > +V; case '<=': return +A <= +V; case '>=': return +A >= +V;
        case 'BEGINSWITH': return String(A ?? '').startsWith(V); case 'ENDSWITH': return String(A ?? '').endsWith(V);
        case 'CONTAINS': return Array.isArray(A) ? A.includes(V) : String(A ?? '').includes(V);
        case 'LIKE': return new RegExp('^' + String(V).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', ci ? 'i' : '').test(String(a ?? ''));
        case 'MATCHES': try { return new RegExp('^(?:' + V + ')$', ci ? 'i' : '').test(String(a ?? '')); } catch (e) { return false; }
        case 'IN': return Array.isArray(V) ? V.includes(A) : String(V).includes(A);
        default: throw new Error('Unknown operator ' + op);
      }
    };
  };
  const f = or(); if (i < T.length) throw new Error('Unexpected “' + T[i].v + '”');
  return f;
}
// Prüft einen Filter gegen eine Glyphe; get(key) liefert die Eigenschaft (name, category, subCategory, case, script …)
const cache = new Map();
export function predicateMatches(src, get) {
  if (!src || !String(src).trim()) return true;
  let f = cache.get(src); if (f === undefined) { try { f = parsePredicate(src); } catch (e) { f = null; } cache.set(src, f); }
  if (!f) return false; try { return !!f(get); } catch (e) { return false; }
}
export function predicateError(src) { try { parsePredicate(src); return null; } catch (e) { return e.message; } }
