// Handbuch „Automatic Alignment“: Glyphen nur aus Komponenten folgen ihrer Basis-Glyphe sofort (Breite, Lage der Basis,
// Akzente an den Ankern). Wird die Basis geändert (z. B. LSB von U), ziehen Ú, Ù, Ü … mit – wie beim Export (fontbuilder).
// „=+25“/„=-10“ im LSB/RSB eines solchen Komposits verschiebt die automatischen Abstände; andere Schlüssel gehen dort nicht.
import { app, hooks } from './app.js';
import { compAnchors, placeOn, isAutoAligned } from './compview.js';

const OFF = /^=\s*([+-])\s*(\d+(?:\.\d+)?)\s*$/;
export const isOffsetKey = (k) => OFF.test(String(k || '').trim());
const offOf = (g, L, side) => { const k = (L.keys && L.keys[side]) || (g.keys && g.keys[side]); const m = OFF.exec(String(k || '').trim()); return m ? (m[1] === '-' ? -1 : 1) * +m[2] : 0; };
// eine Ebene neu ausrichten; true = geändert
export function alignLayer(f, g, M) {
  const L = g.layers[M]; if (!L || !L.components.length || !isAutoAligned(L, L.components[0])) return false;
  const before = JSON.stringify([L.width, L.components.map((c) => [c.x, c.y])]);
  const offL = offOf(g, L, 'lsb'), offR = offOf(g, L, 'rsb'); let cursor = offL, bases = 0;
  L.components.forEach((c, k) => {
    if (c.alignment === -1) return; const CL = f.layer(c.ref, M); if (!CL) return;
    if (k > 0) {
      const own = compAnchors(c, M);
      for (const a of own) { if (a.name[0] !== '_') continue; if (c.anchor && c.anchor.replace(/_\d+$/, '') !== a.name.slice(1)) continue; const want = c.anchor || a.name.slice(1);
        for (let j = k - 1; j >= 0; j--) { const ha = compAnchors(L.components[j], M).find((x) => x.name === want); if (ha) { placeOn(c, a, ha); return; } } }
      const en = own.find((x) => x.name === '#entry'); const ex = en && compAnchors(L.components[k - 1], M).find((x) => x.name === '#exit'); if (ex) { placeOn(c, en, ex); { const sx = c.sx != null ? +c.sx : 1; cursor = sx < 0 ? c.x : c.x + (CL.width || 0) * sx; } bases++; return; } /* Handbuch: über #exit/#entry verbundene Basen; die Breite endet an der letzten Basis */
      if (own.some((a) => a.name[0] === '_')) return; /* Akzent ohne passenden Anker: bleibt, wo er ist */
    }
    { const sx = c.sx != null ? +c.sx : 1; const w = (CL.width || 0) * Math.abs(sx); c.x = Math.round(sx < 0 ? cursor + w : cursor); cursor += w; bases++; } /* gespiegelte Basis: Breitenkasten bleibt an seinem Platz */
  });
  if (bases) L.width = Math.round(cursor + offR);
  return JSON.stringify([L.width, L.components.map((c) => [c.x, c.y])]) !== before;
}
// alle Komposits, die (auch über mehrere Stufen) „name“ benutzen, im Master M nachziehen
export function syncDependents(name, M) {
  const f = app.font; if (!f || !f.masters.includes(M) || f.project.autoAlign === false) return [];
  const done = new Set([name]), out = []; let wave = [name];
  while (wave.length) { const next = [];
    for (const g of f.glyphs) { if (done.has(g.name)) continue; const L = g.layers[M]; if (!L || !L.components.some((c) => wave.includes(c.ref))) continue;
      done.add(g.name); if (alignLayer(f, g, M)) out.push(g.name); next.push(g.name); }
    wave = next; }
  return out;
}
export function initAutoAlign() {
  hooks.derived = hooks.derived || [];
  hooks.derived.push((name, masters) => { const f = app.font; const g = f && f.glyph(name); for (const M of masters) { if (g && f.project.autoAlign !== false && f.masters.includes(M)) alignLayer(f, g, M); /* auch die eigene Glyphe (z. B. nach Add Component) */ syncDependents(name, M); } });
}
