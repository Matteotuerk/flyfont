// Text-Tokens im Feature-Code wie in Glyphs 3/4 (Verhalten nach glyphsLib/builder/tokens.py, Apache-2.0, nachgebaut):
//   $[predicate]          -> Liste passender Glyphennamen, z. B. $[case == upper], $[name endswith ".sc"],
//                             $[category == "Letter" and not subCategory == "Ligature"], $[name in {"a","b"}]
//   ${ausdruck}           -> Zahl aus Zahlwerten (Schriftinfo -> Zahlen) mit + - * / ( )
//   $name                 -> Zahlwert pro Master
//   ${glyph:width}        -> Eigenschaft einer Glyphe: width, LSB, RSB, anchors.top.x …

const OBJECTS = ['hasComponents', 'hasCorners', 'hasAnnotations', 'isFullColorGlyph', 'isSVGColorGlyph', 'isAppleColorGlyph', 'isColorPaletteGlyph', 'hasAlignedWidth', 'hasPostScriptHints', 'hasTrueTypeHints', 'isHangulKeyGlyph', 'locked', 'hasHints', 'hasSpecialLayers', 'isSmartGlyph', 'isCornerGlyph', 'isAnyColorGlyph', 'mastersCompatible',
  'case', 'colorIndex', 'countOfLayers', 'countOfTags', 'countOfUnicodes', 'direction', 'category', 'leftKerningGroup', 'leftMetricsKey', 'name', 'note',
  'production', 'productionName', 'rightKerningGroup', 'rightMetricsKey', 'script', 'string', 'subCategory', 'tags', 'unicode', 'unicodeChar',
  'unicodeString', 'widthMetricsKey', 'export'];
const OBJ_RE = new RegExp('^\\s*(' + OBJECTS.join('|') + ')\\b');
const CMP_RE = /^\s*(beginswith|contains|endswith|like|matches|==?|>=|=>|<=|=<|!=|<>|>|<|between|in)\s*/i;

function evalNumber(expr) {
  if (!/^[\d.+\-*/() ]*$/.test(expr)) throw new Error('Ungültiger Zahl-Ausdruck: ' + expr);
  // einfacher Parser (kein eval): Punkt-vor-Strich, Klammern, Vorzeichen
  let s = expr.replace(/\s+/g, ''), i = 0;
  const num = () => { const m = /^\d+(\.\d+)?|^\.\d+/.exec(s.slice(i)); if (!m) throw new Error('Zahl erwartet in „' + expr + '“'); i += m[0].length; return +m[0]; };
  const factor = () => { if (s[i] === '+') { i++; return factor(); } if (s[i] === '-') { i++; return -factor(); } if (s[i] === '(') { i++; const v = sum(); if (s[i] !== ')') throw new Error('„)“ fehlt in „' + expr + '“'); i++; return v; } return num(); };
  const prod = () => { let v = factor(); while (s[i] === '*' || s[i] === '/') { const o = s[i++]; const w = factor(); v = o === '*' ? v * w : v / w; } return v; };
  const sum = () => { let v = prod(); while (s[i] === '+' || s[i] === '-') { const o = s[i++]; const w = prod(); v = o === '+' ? v + w : v - w; } return v; };
  const v = sum(); if (i < s.length) throw new Error('Unerwartet „' + s.slice(i) + '“ in „' + expr + '“'); return v;
}
const like = (got, pat) => new RegExp('^' + String(pat).replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/\[!/g, '[^') + '$').test(String(got));
const contains = (got, exp) => (Array.isArray(got) ? got.includes(exp) : String(got == null ? '' : got).includes(String(exp)));
const CMP = {
  beginswith: (g, e) => String(g == null ? '' : g).startsWith(e), endswith: (g, e) => String(g == null ? '' : g).endsWith(e), contains, like,
  matches: (g, e) => new RegExp(e).test(String(g == null ? '' : g)),
  '==': (g, e) => g == e || (g == null && (e === '' || e === false)), '!=': (g, e) => !(g == e || (g == null && (e === '' || e === false))),
  '>=': (g, e) => g >= e, '<=': (g, e) => g <= e, '>': (g, e) => g > e, '<': (g, e) => g < e,
  between: (g, e) => g >= e[0] && g <= e[1], in: (g, e) => e.includes(g),
};

// ctx: {glyphs: [{name, export, category, ...}], numbers: {name: value}, layerValue: (glyph, prop) => number}
export function expandTokens(code, ctx) {
  if (!code || code.indexOf('$') < 0) return code;
  const numbers = ctx.numbers || {};
  const bare = (n) => { if (!(n in numbers)) throw new Error('Unbekannter Zahlwert „$' + n + '“ (Schriftinfo → Zahlen)'); return String(numbers[n]); };
  const numberToken = (tok, glyph) => {
    let e = '', t = tok;
    while (t.length) {
      if ('0123456789.+-*/() '.includes(t[0])) { e += t[0]; t = t.slice(1); continue; }
      const m = (glyph ? /^[A-Za-z0-9_.]+/ : /^\w+/).exec(t); if (!m) throw new Error('Unbekanntes Zeichen „' + t[0] + '“ in ${' + tok + '}');
      let v = null;
      if (glyph) { const lv = ctx.layerValue ? ctx.layerValue(glyph, m[0]) : null; if (lv != null) v = String(lv); }
      e += v != null ? v : bare(m[0]); t = t.slice(m[0].length);
    }
    return String(Math.trunc(evalNumber(e)));
  };
  const predicate = (orig) => {
    let p = orig;
    const err = (what) => { throw new Error(what + ' erwartet, „' + (p.trim().split(/\s+/)[0] || 'Ende') + '“ gefunden in $[' + orig + ']'); };
    const take = (m) => { p = p.slice(m[0].length); return m; };
    const value = () => {
      let m = /^\s*"([^"]*)"/.exec(p) || /^\s*'([^']*)'/.exec(p); if (m) { take(m); return m[1]; }
      if ((m = /^\s*(yes|true)\b/i.exec(p))) { take(m); return true; }
      if ((m = /^\s*(no|false)\b/i.exec(p))) { take(m); return false; }
      if ((m = /^\s*(-?\d+(?:\.\d+)?)/.exec(p))) { take(m); return +m[1]; }
      if ((m = /^\s*(\w+)/.exec(p))) { take(m); return m[1]; }
      return err('Wert');
    };
    const aggregate = () => { let m = /^\s*\{/.exec(p); if (!m) err('„{…}“'); take(m); const vs = [value()]; while ((m = /^\s*,/.exec(p))) { take(m); vs.push(value()); } m = /^\s*\}/.exec(p); if (!m) err('„}“'); take(m); return vs; };
    // Grammatik wie Glyphs: OR < AND < NOT < ( … ) | Vergleich; „name in class(X)“, „"ipa" in tags“, „layer.anchors.top.y > 600“
    const word = (re) => { const m = re.exec(p); if (m) take(m); return m; };
    const objVal = (g, obj) => {
      if (obj.startsWith('layer.')) { if (!ctx.layerValue) return null; try { return ctx.layerValue(g.name, obj.slice(6)); } catch (e) { return null; } }
      const v = g[obj]; return obj === 'tags' && typeof v === 'string' ? v.split(/[\s,]+/).filter(Boolean) : v;
    };
    const OBJ2 = new RegExp('^\\s*(layer(?:\\.[A-Za-z_][\\w]*)+|' + OBJECTS.join('|') + ')\\b');
    const classArg = () => { const m = word(/^\s*class\s*\(\s*@?([\w.\-]+)\s*\)/i); if (!m) return null; return new Set(classOf(m[1])); };
    const comparison = () => {
      let m, obj, cmp, exp, set = null;
      if ((m = OBJ2.exec(p))) {
        take(m); obj = m[1]; m = CMP_RE.exec(p) || err('Vergleich'); take(m); cmp = ({ '=': '==', '=>': '>=', '=<': '<=', '<>': '!=' })[m[1]] || m[1].toLowerCase();
        if (cmp === 'in') { set = classArg(); if (!set) exp = aggregate(); } else exp = cmp === 'between' ? aggregate() : value();
      } else if (/\bin\b/i.test(p)) { exp = value(); m = CMP_RE.exec(p) || err('„in“'); take(m); m = OBJ2.exec(p) || err('Glyphen-Eigenschaft'); take(m); obj = m[1]; cmp = 'contains'; }
      else err('Glyphen-Eigenschaft (name, category, case …)');
      const out = new Set();
      for (const g of ctx.glyphs) { if (g.export === false) continue; const v = objVal(g, obj); if (set ? set.has(String(v)) : CMP[cmp](v, exp)) out.add(g.name); }
      return out;
    };
    const unary = () => {
      if (word(/^\s*(not\b|!(?!=))\s*/i)) { const inner = unary(); const all = new Set(ctx.glyphs.filter((g) => g.export !== false).map((g) => g.name)); for (const n of inner) all.delete(n); return all; }
      if (word(/^\s*\(/)) { const r = orExpr(); if (!word(/^\s*\)/)) err('„)“'); return r; }
      return comparison();
    };
    const andExpr = () => { let r = unary(); while (word(/^\s*(and\b|&&)\s*/i)) { const q = unary(); r = new Set([...r].filter((n) => q.has(n))); } return r; };
    const orExpr = () => { let r = andExpr(); while (word(/^\s*(or\b|\|\|)\s*/i)) { const q = andExpr(); for (const n of q) r.add(n); } return r; };
    const parse = () => { const r = orExpr(); if (p.trim()) err('„and“/„or“'); const order = ctx.glyphs.map((g) => g.name); return order.filter((n) => r.has(n)); };
    return parse();
  };
  // Klassen aus dem Feature-Code (für class(Name) in Prädikaten); Inhalt wird selbst aufgelöst (Tokens, @Andere)
  const classCache = {}, busy = new Set();
  const classOf = (name) => {
    if (classCache[name]) return classCache[name]; if (busy.has(name)) return [];
    const re = new RegExp('@' + name.replace(/[.\-]/g, '\\$&') + '\\s*=\\s*\\['); const src = re.test(code) ? code : String(ctx.allCode || ''); const m = re.exec(src); if (!m) throw new Error('Unbekannte Klasse „' + name + '“ in class(…)');
    let i = m.index + m[0].length, d = 1; const st = i; while (i < src.length && d) { if (src[i] === '[') d++; else if (src[i] === ']') d--; i++; }
    busy.add(name); let body = src.slice(st, i - 1); body = expandTokens(body, ctx);
    const out = body.split(/\s+/).filter(Boolean).flatMap((t) => (t[0] === '@' ? classOf(t.slice(1)) : [t])); busy.delete(name); return (classCache[name] = out);
  };
  const closeBracket = (t) => { let d = 0; for (let i = 1; i < t.length; i++) { if (t[i] === '[') d++; else if (t[i] === ']') { d--; if (d === 0) return i; } } return -1; };
  let out = '', s = code;
  while (s.length) {
    const k = s.indexOf('$'); if (k < 0) { out += s; break; }
    out += s.slice(0, k); s = s.slice(k);
    let m;
    if ((m = /^\$\{([^}:]+):([^}]+)\}/.exec(s))) out += numberToken(m[2], m[1]);
    else if ((m = /^\$\{([^}]+)\}/.exec(s))) out += numberToken(m[1]);
    else if (s[1] === '[' && closeBracket(s) > 0) { const e = closeBracket(s); m = [s.slice(0, e + 1)]; out += predicate(s.slice(2, e)).join(' '); }
    else if ((m = /^\$(\w+)\b/.exec(s))) out += bare(m[1]);
    else throw new Error('Unbekanntes Token „' + s.slice(0, 10) + '“');
    s = s.slice(m[0].length);
  }
  return out;
}
export const evalNumberExpression = evalNumber;
