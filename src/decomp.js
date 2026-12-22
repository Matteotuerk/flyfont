// Handbuch „Decomposing“: Glyph › Decompose (Strg+Umschalt+D) löst alle Komponenten samt verschachtelten in Pfade UND Anker auf.
// Kontextmenü „Decompose“ auf einer Komponente löst nur die gewählten auf; verschachtelte Komponenten bleiben dabei Komponenten.
import { app, cmd, cmdById, editLayer, toast, activeGlyphName } from './app.js';
import { compMatrix, transformPath, reversePath, applyM, partsHook } from './model.js';
import { withStrokes } from './monoline.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const isTranslate = (m) => Math.abs(m[0] - 1) < 1e-9 && Math.abs(m[3] - 1) < 1e-9 && Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9;
const tp = (c, P) => { const at = c.attr || {}; const q = transformPath(+at.reverse ? reversePath(P) : P, compMatrix(c)); if (+at.mask) q.attr = { ...(q.attr || {}), mask: 1 }; return q; };

// Anker einer Glyphe inklusive der aus ihren Komponenten (Basis zuerst; eigene Anker haben Vorrang, „_“-Anker der Akzente nicht)
export function flatAnchors(f, name, mk, depth = 0) {
  const L = f.layer(name, mk); if (!L) return []; const out = L.anchors.map((a) => ({ ...a }));
  if (depth < 8) L.components.forEach((c, k) => { const m = compMatrix(c);
    for (const a of flatAnchors(f, c.ref, f.masterOfKey(c.ref, mk), depth + 1)) { if (a.name[0] === '_' && (k > 0 || depth > 0)) continue; const q = applyM(m, [a.x, a.y]); const i = out.findIndex((b) => b.name === a.name);
      const na = { ...a, x: Math.round(q[0]), y: Math.round(q[1]) }; if (i < 0) out.push(na); else if (k > 0 && !L.anchors.some((b) => b.name === a.name)) out[i] = na; /* Akzent mit eigenem „top“ hebt das „top“ an */ } });
  return out;
}
// eine Komponente auflösen; full = auch verschachtelte Komponenten zu Pfaden
function explode(f, L, k, mk, full) {
  const c = L.components[k]; const smart = f.smartPaths(c, f.masterOfKey(c.ref, mk));
  let paths, comps = [];
  if (smart || full) paths = (smart || f.flatPaths(c.ref, f.masterOfKey(c.ref, mk))).map((P) => tp(c, P));
  else {
    const R = f.layer(c.ref, f.masterOfKey(c.ref, mk)); const own = R ? withStrokes(partsHook.apply ? partsHook.apply(f, c.ref, f.masterOfKey(c.ref, mk), R) : R.paths) : [];
    paths = own.map((P) => tp(c, P)); const m = compMatrix(c);
    for (const c2 of (R ? R.components : [])) { const m2 = mul(m, compMatrix(c2));
      if (isTranslate(m) || isTranslate(compMatrix(c2)) && Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9) { const n = clone(c2); n.x = Math.round(m2[4] * 100) / 100; n.y = Math.round(m2[5] * 100) / 100; if (!isTranslate(m)) { n.sx = m2[0]; n.sy = m2[3]; } delete n.alignment; comps.push(n); }
      else paths.push(...f.flatPaths(c2.ref, f.masterOfKey(c2.ref, mk)).map((P) => transformPath(P, m2))); /* gedreht in gedreht: nicht als eine Komponente darstellbar */ }
  }
  return { paths, comps };
}
export function decomposeLayer(f, L, which, mk, full) {
  if (full) { /* Anker aus den Komponenten übernehmen (vor dem Auflösen; eigene Anker der Glyphe bleiben) */
    const anchors = []; which.forEach((k, i) => { const c = L.components[k]; if (!c) return; const m = compMatrix(c);
      for (const a of flatAnchors(f, c.ref, f.masterOfKey(c.ref, mk), 1)) { if (a.name[0] === '_') continue; const q = applyM(m, [a.x, a.y]); const j = anchors.findIndex((b) => b.name === a.name); const na = { name: a.name, x: Math.round(q[0]), y: Math.round(q[1]) }; if (j < 0) anchors.push(na); else if (i > 0) anchors[j] = na; } });
    for (const a of anchors) if (!L.anchors.some((b) => b.name === a.name)) L.anchors.push(a); }
  const add = [];
  for (const k of which.slice().sort((a, b) => b - a)) { if (!L.components[k]) continue; const r = explode(f, L, k, mk, full); L.paths.push(...r.paths); L.components.splice(k, 1); add.unshift(...r.comps); }
  L.components.push(...add);
  return which.length;
}
export function initDecompose() {
  const c = cmdById.get('decompose'); if (!c) return;
  c.run = () => { const sel = [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]);
    editLayer('Decompose Components', (L) => { const which = sel.length ? sel : L.components.map((_, k) => k); decomposeLayer(app.font, L, which, app.master, true); app.sel.clear(); }); };
  cmd('decomposeSel', '', 'Decompose', '', () => { const sel = [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]); if (!sel.length) return toast('Select a component first.', 'info');
    editLayer('Decompose', (L) => { decomposeLayer(app.font, L, sel, app.master, false); app.sel.clear(); }); }, { enabled: () => !!activeGlyphName() && [...app.sel].some((k) => k[0] === 'k') });
}
/* Maße für automatischen Feature-Code (iMatra-Varianten): Breite und Anker samt Komponenten im ersten Master */
export const feaGeo = (f) => (n) => { const mk = f.masters[0]; const L = f.layer(n, mk); if (!L) return null; const a = {}; for (const an of flatAnchors(f, n, mk)) a[an.name] = an.x; return { width: L.width, anchors: a }; };
