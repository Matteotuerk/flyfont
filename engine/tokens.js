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
    const parse = () => {
      let m = /^\s*(not|!)\s+/i.exec(p); const inv = !!m; if (m) take(m);
      let obj, cmp, exp;
      if ((m = OBJ_RE.exec(p))) { take(m); obj = m[1]; m = CMP_RE.exec(p) || err('Vergleich'); take(m); cmp = ({ '=': '==', '=>': '>=', '=<': '<=', '<>': '!=' })[m[1]] || m[1].toLowerCase(); exp = cmp === 'in' || cmp === 'between' ? aggregate() : value(); }
      else if (/\bin\b/i.test(p)) { exp = value(); m = CMP_RE.exec(p) || err('„in“'); take(m); m = OBJ_RE.exec(p) || err('Glyphen-Eigenschaft'); take(m); obj = m[1]; cmp = 'contains'; }
      else err('Glyphen-Eigenschaft (name, category, case …)');
      const out = [];
      for (const g of ctx.glyphs) { if (g.export === false) continue; let ok = !!CMP[cmp](g[obj], exp); if (inv) ok = !ok; if (ok) out.push(g.name); }
      m = /^\s*(and|&&|or|\|\|)\s*/i.exec(p);
      if (m) {
        take(m); const rest = parse();
        if (/^(and|&&)$/i.test(m[1])) { const s2 = new Set(rest); return out.filter((n) => s2.has(n)); }
        const s1 = new Set(out); return out.concat(rest.filter((n) => !s1.has(n)));
      }
      if (p.trim()) err('„and“/„or“');
      return out;
    };
    return parse();
  };
  let out = '', s = code;
  while (s.length) {
    const k = s.indexOf('$'); if (k < 0) { out += s; break; }
    out += s.slice(0, k); s = s.slice(k);
    let m;
    if ((m = /^\$\{([^}:]+):([^}]+)\}/.exec(s))) out += numberToken(m[2], m[1]);
    else if ((m = /^\$\{([^}]+)\}/.exec(s))) out += numberToken(m[1]);
    else if ((m = /^\$\[([^\]]+)\]/.exec(s))) out += predicate(m[1]).join(' ');
    else if ((m = /^\$(\w+)\b/.exec(s))) out += bare(m[1]);
    else throw new Error('Unbekanntes Token „' + s.slice(0, 10) + '“');
    s = s.slice(m[0].length);
  }
  return out;
}
export const evalNumberExpression = evalNumber;
