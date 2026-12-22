// Ductus – Path-Befehle wie in Glyphs: Correct Path Direction / Tidy up Paths / Add Extremes
// mit Auswahl (nur gewählte Pfade), ohne Auswahl (ganze Ebene), in der Übersicht für alle gewählten Glyphen,
// „for all Masters“ (Strg+Alt+Umschalt+R / +T) und Runden aufs Raster.
import { app, editLayer, editFont, toast, cmd, cmdById, curTab, activeLayer } from './app.js';
import { pathToQuadratic, pathToCubic, pathsToQuadratic } from './quadratic.js';
import { initQuadEdit } from './quadedit.js';
import * as GW from '../engine/fontbuilder.js';
import { nudgeTension } from '../engine/curvetools.js';
import { gridStep } from './textline.js';
import { compMatrix, transformPath, clone as cloneM, reversePath } from './model.js';

const isFont = () => { const t = curTab(); return t && t.type === 'font'; };
const names = () => (isFont() ? [...app.fontSel] : (() => { const t = curTab(); const n = t && t.text ? t.text[t.active] : null; return n && n !== '\n' && app.font.glyph(n) ? [n] : []; })());
const rnd = (v, g) => Math.round(v / g) * g;

// Befehl auf eine Ebene anwenden; sel = Set der Auswahl-Schlüssel (nur für die aktive Ebene)
function applyTo(L, c, sel) {
  const anySel = sel && [...sel].some((k) => k[0] === 'n');
  const paths = L.paths.map((P, ci) => ({ closed: P.closed, pts: P.pts.map((q, i) => ({ a: q.a, l: q.l, r: q.r, smooth: q.smooth, sel: anySel && sel.has('n:' + ci + ':' + i) ? 'a' : '' })) }));
  const r = GW.pathCommand(paths, c);
  const g = gridStep(); const round = (c === 'extremes' || c === 'extremesForce') && g >= 1;
  const before = new Set(L.paths.map((P) => JSON.stringify(P.pts.map((q) => q.a))));
  L.paths = r.paths.map((P) => { const pts = P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, smooth: !!q.smooth }));
    // neue Extrempunkte liegen wie in Glyphs auf dem Raster (Griffe gleiten mit)
    if (round && !before.has(JSON.stringify(pts.map((q) => q.a)))) for (const q of pts) { const nx = rnd(q.a[0], g), ny = rnd(q.a[1], g); const dx = nx - q.a[0], dy = ny - q.a[1]; if (dx || dy) { q.a = [nx, ny]; q.l = [q.l[0] + dx, q.l[1] + dy]; q.r = [q.r[0] + dx, q.r[1] + dy]; } }
    return { closed: P.closed !== false, pts }; });
  if (c === 'direction' && !anySel && L.paths.length > 1) { /* Handbuch: ordnet auch die Formenfolge neu – von links nach rechts, bei gleicher Lage von unten nach oben */
    const bb = (P) => { let x = Infinity, y = Infinity; for (const q of P.pts) { x = Math.min(x, q.a[0]); y = Math.min(y, q.a[1]); } return [x, y]; };
    const k = L.paths.map((P, i) => ({ P, i, b: bb(P) })); k.sort((u, v) => (Math.round(u.b[0]) - Math.round(v.b[0])) || (Math.round(u.b[1]) - Math.round(v.b[1])) || (u.i - v.i)); L.paths = k.map((o) => o.P); }
  return r.info || '';
}
const LABEL = { direction: 'Correct Path Direction', tidy: 'Tidy up Paths', extremes: 'Add Extremes', extremesForce: 'Force Extremes' };
export function runPathCommand(c, allMasters) {
  const ns = names(); if (!ns.length) { toast('Select glyphs first.', 'info'); return; }
  const label = LABEL[c] + (allMasters ? ' for all Masters' : '');
  if (!isFont() && !allMasters) { let info = ''; editLayer(LABEL[c], (L) => { info = applyTo(L, c, app.sel); app.sel.clear(); }); if (info) toast(info, 'ok', 2200); return; }
  const ms = allMasters ? app.font.masters : [app.master]; let n = 0;
  editFont(label, (f) => { for (const nm of ns) for (const m of ms) { const L = f.layer(nm, m); if (!L || !L.paths.length) continue; const sel = !isFont() && m === app.master ? app.sel : null; applyTo(L, c, sel); n++; } });
  if (!isFont()) app.sel.clear();
  toast(label + ': ' + n + ' layer(s)' + (ns.length > 1 ? ' in ' + ns.length + ' glyphs' : '') + '.', 'ok', 2500);
}

// Path › Other › Convert to Quadratic / Cubic (quadratic.js): ausgewählte Pfade, sonst alle; in der Übersicht alle gewählten Glyphen
function convertCurves(fn, label) {
  const ns = names(); if (!ns.length) { toast('Select glyphs first.', 'info'); return; }
  const conv = (L, sel) => { const pick = sel ? new Set([...sel].filter((k) => k[0] === 'n').map((k) => +k.split(':')[1])) : new Set(); let n = 0; L.paths = L.paths.map((P, ci) => { if (pick.size && !pick.has(ci)) return P; if (!P.pts.some((q, i) => i || P.closed)) return P; n++; return fn(P); }); return n; };
  if (fn === pathToQuadratic) { /* wie cu2qu: alle kompatiblen Ebenen gemeinsam, damit die Master kompatibel bleiben */
    const shape = (L) => L.paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length).join(',');
    const pick = isFont() ? new Set() : new Set([...app.sel].filter((k) => k[0] === 'n').map((k) => +k.split(':')[1])); let n = 0, nl = 0;
    editFont(label, (f) => { for (const nm of ns) { const G = f.glyph(nm); const L0 = isFont() ? G.layers[app.master] : activeLayer(); if (!L0) continue;
      const keys = Object.keys(G.layers).filter((k) => G.layers[k] === L0 || ((!G.layers[k].meta || G.layers[k].meta.kind !== 'backup') && shape(G.layers[k]) === shape(L0))); nl = Math.max(nl, keys.length);
      L0.paths.forEach((P, ci) => { if (pick.size && !pick.has(ci)) return; if (!P.pts.some((q, i) => i || P.closed)) return; const res = pathsToQuadratic(keys.map((k) => G.layers[k].paths[ci])); keys.forEach((k, j) => { G.layers[k].paths[ci] = res[j]; }); n++; }); } });
    if (!isFont()) app.sel.clear(); toast(label + ': ' + n + ' path(s)' + (nl > 1 ? ', in all compatible masters (they stay compatible)' : '') + '.', 'ok', 3000); return; }
  if (!isFont()) { let n = 0; editLayer(label, (L) => { n = conv(L, app.sel); }); app.sel.clear(); toast(label + ': ' + n + ' path(s).', 'ok', 2200); return; }
  let n = 0; editFont(label, (f) => { for (const nm of ns) { const L = f.layer(nm, app.master); if (L && L.paths.length) n += conv(L, null); } });
  toast(label + ': ' + n + ' path(s) in ' + ns.length + ' glyph(s).', 'ok', 2500);
}
export function initPathPlus() {
  setTimeout(initQuadEdit, 0); initFitPm();
  const en = () => names().length > 0;
  for (const [id, fn, lab] of [['toQuadratic', pathToQuadratic, 'Convert to Quadratic'], ['toCubic', pathToCubic, 'Convert to Cubic']]) { const x = cmdById.get(id); if (!x) continue; delete x.todo; delete x.disabledMsg; x.enabled = en; x.run = () => convertCurves(fn, lab); }
  for (const [id, c] of [['correctDirection', 'direction'], ['tidy', 'tidy'], ['addExtremes', 'extremes']]) { const x = cmdById.get(id); if (x) { x.run = () => runPathCommand(c, false); x.enabled = en; } }
  // Glyphs: ⌘⌥⇧R = Correct Path Direction for all Masters (Reverse Contours hat dort kein Kürzel)
  const rev = cmdById.get('reverse'); if (rev && rev.keys === 'Ctrl+Alt+Shift+R') rev.keys = '';
  cmd('correctDirectionAll', 'Path', 'Correct Path Direction for all Masters', 'Ctrl+Alt+Shift+R', () => runPathCommand('direction', true), { enabled: en, syn: 'direction all masters' });
  cmd('tidyAll', 'Path', 'Tidy up Paths for all Masters', 'Ctrl+Alt+Shift+T', () => runPathCommand('tidy', true), { enabled: en, syn: 'redundant points all masters' });
  cmd('decomposeAll', 'Glyph', 'Decompose Components in all Masters', 'Ctrl+Alt+Shift+D', decomposeAllMasters, { enabled: () => names().length > 0, syn: 'decompose all masters components' });
  cmd('forceExtremes', 'Path', 'Force Extremes', '', () => runPathCommand('extremesForce', false), { enabled: en, syn: 'extremes short segments force' }); /* Glyphs: Alt-Variante von Add Extremes, auch bei sehr kurzen Stücken */
  cmd('addExtremesAll', 'Path', 'Add Extremes for all Masters', '', () => runPathCommand('extremes', true), { enabled: en });
}

// Komponente mittransformieren (Spiegeln, Drehen, Schrägstellen, Skalieren) wie Glyphs: Ergebnis als
// Skalierung, Drehung und waagrechte Schrägstellung der Komponente (Reihenfolge scale → rotate → slant), Position = neuer Ursprung
export function transformComponent(c, tp) {
  const o = tp([0, 0]), ex = tp([1, 0]), ey = tp([0, 1]); const T = [ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1]]; // lineare Abbildung (Spalten)
  const M0 = compMatrix(c); const a = T[0] * M0[0] + T[2] * M0[1], b = T[1] * M0[0] + T[3] * M0[1], cc = T[0] * M0[2] + T[2] * M0[3], d = T[1] * M0[2] + T[3] * M0[3];
  // M = [[a, cc], [b, d]] = K(u)·R(θ)·S(sx, sy)
  const m00 = a, m10 = b, m01 = cc, m11 = d; let u = 0;
  const A = -m11 * m10, B = m01 * m10 + m11 * m00, C = -(m01 * m00 + m10 * m11);
  if (Math.abs(A) < 1e-12) { if (Math.abs(B) > 1e-12) u = -C / B; } else { const D = B * B - 4 * A * C; if (D >= 0) { const s = Math.sqrt(D); const r1 = (-B + s) / (2 * A), r2 = (-B - s) / (2 * A); u = Math.abs(r1) < Math.abs(r2) ? r1 : r2; } }
  let th = Math.atan2(m10, m00 - u * m10); let sx = Math.hypot(m10, m00 - u * m10); const co = Math.cos(th), si = Math.sin(th);
  let sy = Math.abs(co) > 1e-6 ? m11 / co : -(m01 - u * m11) / si;
  let deg = th * 180 / Math.PI; if (Math.abs(Math.abs(deg) - 180) < 1e-6) { deg = 0; sx = -sx; sy = -sy; }
  const R = (v, n) => Math.round(v * n) / n;
  const p = tp([+c.x || 0, +c.y || 0]); c.x = Math.round(p[0]); c.y = Math.round(p[1]);
  sx = R(sx, 100000); sy = R(sy, 100000); deg = R(deg, 1000); const sl = R(Math.atan(u) * 180 / Math.PI, 1000);
  if (sx === 1 && sy === 1) { delete c.sx; delete c.sy; } else { c.sx = sx; c.sy = sy; }
  if (deg) c.angle = deg; else delete c.angle;
  if (sl) c.slant = [sl, 0]; else delete c.slant;
}

// Decompose Components in all Masters (Alt-Variante in Glyphs), auch für mehrere Glyphen in der Übersicht
export function decomposeAllMasters() {
  const ns = names(); if (!ns.length) return; const selK = !isFont() ? [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]) : []; let n = 0;
  editFont('Decompose Components in all Masters', (f) => {
    for (const nm of ns) for (const m of f.masters) { const L = f.layer(nm, m); if (!L || !L.components.length) continue; const which = (selK.length ? selK : L.components.map((_, k) => k)).filter((k) => L.components[k]).sort((a, b) => b - a);
      for (const k of which) { const c = L.components[k]; const mk = f.masterOfKey(nm, m); const sub = f.smartPaths(c, mk) || f.flatPaths(c.ref, mk); const at = c.attr || {};
        const ps = sub.map((P) => transformPath(+at.reverse ? reversePath(P) : P, compMatrix(c))).map((P) => { const q = cloneM(P); if (+at.mask) q.attr = { ...(q.attr || {}), mask: 1 }; return q; });
        L.paths.push(...ps); L.components.splice(k, 1); n++; } }
  });
  app.sel.clear(); toast(n ? n + ' component(s) decomposed in all masters.' : 'No components to decompose.', n ? 'ok' : 'info');
}

// ---- Handbuch B11: Fit Curve „−“/„+“ verkürzt/verlängert die Griffe der gewählten Segmente gleichmäßig (Umschalt: größerer Schritt) ----
function tensionStep(d) {
  if (isFont()) { /* Übersicht: alle Kurven der gewählten Glyphen (aktiver Master, mit „All masters“ alle) */ const ns = [...app.fontSel].filter((x) => app.font.glyph(x)); if (!ns.length) return toast('Select glyphs in the grid first.', 'info'); let n = 0; const ms = app.settings.fpAllMasters ? app.font.masters : [app.master];
    editFont(d > 0 ? 'Rounder Curves' : 'Flatter Curves', (f) => { for (const nm of ns) for (const m of ms) { const L = f.layer(nm, m); if (!L) continue; for (const P of L.paths) { if (P.quad) continue; const r = nudgeTension(P.pts, P.closed, null, d); n += r.changed; r.pts.forEach((q, k) => { P.pts[k].l = q.l.map(Math.round); P.pts[k].r = q.r.map(Math.round); }); } } }); return; }
  const by = new Map(); for (const k of app.sel) { const s = k.split(':'); if (s[0] !== 'n') continue; if (!by.has(+s[1])) by.set(+s[1], []); by.get(+s[1]).push(+s[2]); }
  let n = 0; editLayer(d > 0 ? 'Rounder Curves' : 'Flatter Curves', (L) => { const it = by.size ? by : new Map(L.paths.map((P, ci) => [ci, null]));
    for (const [ci, idx] of it) { const P = L.paths[ci]; if (!P || P.quad) continue; const r = nudgeTension(P.pts, P.closed, idx, d); n += r.changed; r.pts.forEach((q, k) => { P.pts[k].l = q.l.map(Math.round); P.pts[k].r = q.r.map(Math.round); }); } });
  if (!n) toast('Select curve segments (both of their nodes) first.', 'info', 2500);
}
export function initFitPm() {
  if (cmdById.get('curveRounder')) return;
  const E = () => { const t = curTab(); return !!t && t.type === 'edit' && !!activeLayer(); };
  cmd('curveRounder', '', 'Rounder Curves (longer handles)', '', () => tensionStep(0.02), { enabled: E, syn: 'fit curve plus tension' });
  cmd('curveFlatter', '', 'Flatter Curves (shorter handles)', '', () => tensionStep(-0.02), { enabled: E, syn: 'fit curve minus tension' });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.fitPm'); if (!b) return; e.preventDefault(); e.stopPropagation(); if (!E() && !isFont()) return; const d = (b.textContent.trim() === '+' ? 1 : -1) * (e.shiftKey ? 0.1 : 0.02); tensionStep(d); }, true);
}

// Handbuch B91: vor dem Löschen von Glyphen die Komponenten, die auf sie zeigen, in allen Ebenen auflösen (innerhalb von editFont aufrufen)
export function decomposeRefs(f, refs) {
  const R = new Set(refs); let n = 0;
  for (const g of f.glyphs) { if (R.has(g.name)) continue; for (const key of Object.keys(g.layers)) { const L = g.layers[key]; if (!L.components || !L.components.some((c) => R.has(c.ref))) continue; const mk = f.masterOfKey(g.name, key);
    for (let k = L.components.length - 1; k >= 0; k--) { const c = L.components[k]; if (!R.has(c.ref)) continue; const sub = f.smartPaths(c, mk) || f.flatPaths(c.ref, mk); const at = c.attr || {};
      const ps = sub.map((P) => transformPath(+at.reverse ? reversePath(P) : P, compMatrix(c))).map((P) => { const q = cloneM(P); if (+at.mask) q.attr = { ...(q.attr || {}), mask: 1 }; return q; });
      L.paths.push(...ps); L.components.splice(k, 1); n++; } } }
  return n;
}
