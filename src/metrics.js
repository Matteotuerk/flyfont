// Ductus – Eingaben für LSB/Breite/RSB wie in Glyphs:
//  50, -10 → fester Wert        +10 / +-10 → relativ zum jetzigen Wert
//  =n   → gleicher Wert wie n (gleiche Seite)     =|o → Wert der Gegenseite von o
//  =n+5, =n*1.1, =40+10 → Rechnung; Schlüssel (=…) werden gemerkt und mit „Metriken aktualisieren“ neu angewendet
export function sideValue(font, name, master, k) {
  const L = font.layer(name, master); if (!L) return NaN; if (k === 'width') return L.width;
  const b = font.bounds(name, master); if (!b) return NaN;
  return k === 'lsb' ? b.xMin : L.width - b.xMax;
}
/* Seitenabstand auf Höhe y (für „=A@200“): Schnitt der Umrisse mit der Waagrechten, wie Glyphs */
export function sideAt(font, name, master, k, y) {
  const L = font.layer(name, master); if (!L) return NaN; let x0 = Infinity, x1 = -Infinity;
  for (const P of font.flatPaths(name, master)) { const n = P.pts.length; if (n < 2) continue; const pts = [];
    for (let i = 0; i < (P.closed ? n : n - 1); i++) { const a = P.pts[i], b = P.pts[(i + 1) % n]; for (let j = 0; j <= 16; j++) { const t = j / 16, u = 1 - t; pts.push([u * u * u * a.a[0] + 3 * u * u * t * a.r[0] + 3 * u * t * t * b.l[0] + t * t * t * b.a[0], u * u * u * a.a[1] + 3 * u * u * t * a.r[1] + 3 * u * t * t * b.l[1] + t * t * t * b.a[1]]); } }
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1]; if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue; const x = a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]); if (x < x0) x0 = x; if (x > x1) x1 = x; } }
  if (!isFinite(x0)) return sideValue(font, name, master, k);
  return Math.round((k === 'lsb' ? x0 : L.width - x1) * 100) / 100;
}
// Schlüssel einer Seite: Ebenen-Schlüssel (nur dieser Master, eingegeben als ==n) vor Glyphen-Schlüssel (=n)
export function keyFor(font, name, master, k) {
  const L = font.layer(name, master); if (L && L.keys && L.keys[k]) return { key: L.keys[k], layer: true };
  const g = font.glyph(name); return g && g.keys && g.keys[k] ? { key: g.keys[k], layer: false } : null;
}
// So wie im Eingabefeld gezeigt: ==n für Ebenen-Schlüssel, =n für Glyphen-Schlüssel
export function shownKey(font, name, master, k) { const r = keyFor(font, name, master, k); return r ? (r.layer ? '=' : '') + r.key : ''; }
export function evalMetric(font, name, master, k, input) {
  const s0 = String(input).trim(); if (!s0) return null;
  if (/^==/.test(s0)) { const r = evalMetric(font, name, master, k, s0.slice(1)); return r && r.key ? { ...r, layer: true } : r; }
  const s = s0;
  const cur = sideValue(font, name, master, k);
  if (/^\+/.test(s)) { const d = calc(s.slice(1)); return { value: cur + d }; } // „+10“, „+-10“ = relativ
  if (s[0] !== '=' && /^[A-Za-z_.]/.test(s) && font.glyph(s.split(/[\s@+\-*/]/)[0])) return evalMetric(font, name, master, k, '=' + s); /* „n“ ohne = ist wie „=n“ (Glyphs) */
  if (s[0] !== '=') { const v = calc(s); return { value: v }; }
  // Schlüssel
  let expr = s.slice(1).trim(); let opposite = false;
  if (expr[0] === '|') { opposite = true; expr = expr.slice(1).trim(); }
  if (opposite && (expr === '' || /^[+\-*/]/.test(expr)) && k !== 'width') { /* „=|“: Gegenseite derselben Glyphe (zentriert), wie Glyphs */ const v = calc(String(sideValue(font, name, master, k === 'lsb' ? 'rsb' : 'lsb')) + expr); return { value: v, key: s }; }
  const m = /^([A-Za-z_.][\w.\-]*)\s*(?:@\s*(-?\d+(?:\.\d+)?))?(.*)$/.exec(expr);
  let base;
  if (m && font.glyph(m[1])) {
    const side = k === 'width' ? 'width' : opposite ? (k === 'lsb' ? 'rsb' : 'lsb') : k;
    base = m[2] != null && side !== 'width' ? sideAt(font, m[1], master, side, +m[2]) : sideValue(font, m[1], master, side); expr = String(base) + m[3];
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
/* veraltete Schlüssel: Schlüssel ergibt einen anderen Wert als jetzt (Glyphs zeigt sie rot) */
export function staleSides(font, name, master) {
  const out = []; for (const k of ['lsb', 'width', 'rsb']) { const key = shownKey(font, name, master, k); if (!key) continue; const r = evalMetric(font, name, master, k, key); const cur = sideValue(font, name, master, k);
    if (r && !isNaN(r.value) && !isNaN(cur) && Math.abs(Math.round(r.value) - Math.round(cur)) >= 1) out.push(k); }
  return out;
}
