// Schriften vergleichen (wie „Compare Fonts“ in Glyphs): beide Seiten werden als fertige Schrift (OTF/TTF/WOFF-Bytes)
// eingelesen und auf 1000 Einheiten gebracht, damit jede Quelle (.glyphs, OTF, TTF, aktuelles Projekt) gleich behandelt wird.
import { parseFont } from './fontbuilder.js';

const KERN_SET = 'AVWYTLOHnoaveyrw.,0147';

export function fontSnapshot(bytes, label = '') {
  const font = parseFont(bytes), s = 1000 / font.unitsPerEm, glyphs = new Map();
  for (let i = 0; i < font.glyphs.length; i++) {
    const g = font.glyphs.get(i); if (!g || !g.name || g.name === '.notdef') continue;
    const cmds = (g.path && g.path.commands) || [];
    const pts = []; let contours = 0;
    for (const c of cmds) {
      if (c.type === 'M') contours++;
      if (c.type === 'Z') continue;
      pts.push([Math.round(c.x * s), Math.round(c.y * s)]);
    }
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    glyphs.set(g.name, { adv: Math.round(g.advanceWidth * s), uni: (g.unicodes || []).slice().sort((a, b) => a - b), contours, pts, bbox: pts.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null, index: i });
  }
  // Kerning für eine feste Auswahl typischer Paare (GPOS oder kern), damit es auch bei großen Schriften schnell bleibt
  const kern = new Map(), cmap = new Map();
  for (const ch of KERN_SET) { const gi = font.charToGlyph(ch); if (gi && gi.index) cmap.set(ch, gi); }
  for (const [a, ga] of cmap) for (const [b, gb] of cmap) { let v = 0; try { v = font.getKerningValue(ga, gb) || 0; } catch (e) { v = 0; } if (v) kern.set(a + b, Math.round(v * s)); }
  const name = (font.names && font.names.fullName && (font.names.fullName.en || Object.values(font.names.fullName)[0])) || label;
  return { label: label || name, name, upm: font.unitsPerEm, glyphs, kern };
}

export function compareSnapshots(A, B, opts = {}) {
  const tol = opts.tolerance != null ? opts.tolerance : 1;
  const onlyA = [], onlyB = [], width = [], outline = [], unicode = [], kern = [];
  for (const n of A.glyphs.keys()) if (!B.glyphs.has(n)) onlyA.push(n);
  for (const n of B.glyphs.keys()) if (!A.glyphs.has(n)) onlyB.push(n);
  for (const [n, a] of A.glyphs) {
    const b = B.glyphs.get(n); if (!b) continue;
    if (Math.abs(a.adv - b.adv) > tol) width.push({ name: n, a: a.adv, b: b.adv });
    if (a.uni.join() !== b.uni.join()) unicode.push({ name: n, a: a.uni.map(hex).join(' ') || '–', b: b.uni.map(hex).join(' ') || '–' });
    if (a.contours !== b.contours || a.pts.length !== b.pts.length) outline.push({ name: n, detail: a.contours + ' Konturen / ' + a.pts.length + ' Punkte ↔ ' + b.contours + ' / ' + b.pts.length });
    else {
      // gleiche Struktur: größte Abweichung eines Punktes (auch wenn die Startpunkte gleich liegen)
      let max = 0; for (let i = 0; i < a.pts.length; i++) max = Math.max(max, Math.abs(a.pts[i][0] - b.pts[i][0]), Math.abs(a.pts[i][1] - b.pts[i][1]));
      if (max > tol) outline.push({ name: n, detail: 'Punkte bis zu ' + max + ' Einheiten verschoben' });
    }
  }
  const pairs = new Set([...A.kern.keys(), ...B.kern.keys()]);
  for (const p of pairs) { const a = A.kern.get(p) || 0, b = B.kern.get(p) || 0; if (Math.abs(a - b) > tol) kern.push({ pair: p, a, b }); }
  const total = onlyA.length + onlyB.length + width.length + outline.length + unicode.length + kern.length;
  return { onlyA, onlyB, width, outline, unicode, kern, total, same: A.glyphs.size - onlyA.length };
}
const hex = (u) => 'U+' + u.toString(16).toUpperCase().padStart(4, '0');
