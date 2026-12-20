// Flyfont – Eingaben für LSB/Breite/RSB wie in Glyphs:
//  50, -10 → fester Wert        +10 / +-10 → relativ zum jetzigen Wert
//  =n   → gleicher Wert wie n (gleiche Seite)     =|o → Wert der Gegenseite von o
//  =n+5, =n*1.1, =40+10 → Rechnung; Schlüssel (=…) werden gemerkt und mit „Metriken aktualisieren“ neu angewendet
export function sideValue(font, name, master, k) {
  const L = font.layer(name, master); if (!L) return NaN; if (k === 'width') return L.width;
  const b = font.bounds(name, master); if (!b) return NaN;
  return k === 'lsb' ? b.xMin : L.width - b.xMax;
}
export function evalMetric(font, name, master, k, input) {
  const s = String(input).trim(); if (!s) return null;
  const cur = sideValue(font, name, master, k);
  if (/^\+/.test(s)) { const d = calc(s.slice(1)); return { value: cur + d }; } // „+10“, „+-10“ = relativ
  if (s[0] !== '=') { const v = calc(s); return { value: v }; }
  // Schlüssel
  let expr = s.slice(1).trim(); let opposite = false;
  if (expr[0] === '|') { opposite = true; expr = expr.slice(1).trim(); }
  const m = /^([A-Za-z_.][\w.\-]*)(.*)$/.exec(expr);
  let base;
  if (m && font.glyph(m[1])) {
    const side = k === 'width' ? 'width' : opposite ? (k === 'lsb' ? 'rsb' : 'lsb') : k;
    base = sideValue(font, m[1], master, side); expr = String(base) + m[2];
  } else if (m && !/^\d/.test(m[1])) return { value: NaN };
  const v = calc(expr); return { value: v, key: s };
}
// Kleine, sichere Rechnung: Zahlen, + - * / und Klammern
export function calc(s) {
  const src = String(s).replace(/\s+/g, ''); if (!/^[\d.+\-*/()]+$/.test(src)) return NaN;
  let i = 0;
  const num = () => { const m = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i)); if (!m) return NaN; i += m[0].length; return +m[0]; };
  const fac = () => { if (src[i] === '-') { i++; return -fac(); } if (src[i] === '+') { i++; return fac(); } if (src[i] === '(') { i++; const v = expr(); i++; return v; } return num(); };
  const term = () => { let v = fac(); while (src[i] === '*' || src[i] === '/') { const o = src[i++]; const w = fac(); v = o === '*' ? v * w : v / w; } return v; };
  const expr = () => { let v = term(); while (src[i] === '+' || src[i] === '-') { const o = src[i++]; const w = term(); v = o === '+' ? v + w : v - w; } return v; };
  const v = expr(); return i === src.length ? v : NaN;
}
