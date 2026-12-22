// Ductus – eigene TrueType-Anweisungen (wie der TT-Instructor in Glyphs, Grundfunktionen): „Align“ (Punkt aufs
// Pixelraster runden) und „Stem“ (Abstand zweier Punkte als gerundete Stammbreite aus der cvt-Tabelle), je Achse.
// Gespeichert als Glyphs-Hints TTAnchor/TTStem, beim TTF-Export in Bytecode übersetzt (wenn ttfautohint aus ist).
import { assemble, cvtValues, cpRaw, applyTTTables } from './ttasm.js';
import { app, activeLayer, activeGlyphName, editLayer, cmd, toast } from './app.js';
import { selNodes } from './main.js';
import { readTables, writeTables } from '../engine/fontbuilder.js';
import * as opentype from 'opentype.js';
import { niceNameResolver } from '../engine/prodnames.js';
import { ttContext, zoneFor, zoneThr, forGlyph } from './ttzones.js';
import { compMatrix, transformPath } from './model.js';

// Punkte für TrueType-Hints: eigene Pfade, dahinter die Pfade der Komponenten (aufgelöst, an ihrer Stelle).
// Ein Hint-Verweis [k, i] mit k ≥ L.paths.length zeigt so auf einen Punkt einer Komponente (wie in Glyphs:
// Formnummer der Komponente). In zusammengesetzten Glyphen landen die Anweisungen in der Composite-Glyphe.
export function ttPaths(L, master = app.master, font = app.font) {
  if (!L || !(L.components || []).length || !font) return L ? L.paths : [];
  const out = L.paths.slice(); const mk = (font.masters || []).includes(master) ? master : (L.meta && L.meta.master) || master;
  for (const c of L.components) { let sub = []; try { sub = (font.smartPaths && font.smartPaths(c, mk)) || font.flatPaths(c.ref, mk); } catch (e) { sub = []; } const t = compMatrix(c); for (const P of sub) out.push(transformPath(P, t)); }
  return out;
}
if (typeof window !== 'undefined') window.__ffx = Object.assign(window.__ffx || {}, { ttPaths: (...a) => ttPaths(...a), glyphPoints: (...a) => glyphPoints(...a), pathSig: (...a) => pathSig(...a) });
export const ttPt = (TP, k) => (k && TP[k[0]] && TP[k[0]].pts[k[1]] ? TP[k[0]].pts[k[1]].a : null);
// Kennung eines Umrisses (gerundete Koordinaten), um unveränderte importierte TrueType-Glyphen zu erkennen
export function pathSig(paths) { let h = 2166136261 >>> 0; const add = (v) => { h ^= (Math.round(v * 4) & 0xffff); h = Math.imul(h, 16777619) >>> 0; }; for (const P of paths || []) { add(P.pts.length); add(P.closed ? 1 : 0); for (const q of P.pts) for (const v of [q.a, q.l, q.r]) { add(v[0]); add(v[1]); } } return h.toString(36) + ':' + (paths || []).length; }
export const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (b) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
// gewählte Punkte im TT-Werkzeug: eigene Knoten (n:) und Komponenten-Punkte (tn:)
export function ttSelNodes() { const out = selNodes(); for (const k of app.sel) { const s = k.split(':'); if (s[0] === 'tn') out.push([+s[1], +s[2]]); } return out; }
// Punkte einer Glyphe in der Datei (zusammengesetzte rekursiv aufgelöst, wie der Rasterer sie nummeriert)
export function glyphPoints(entry, gi, depth = 0) {
  const d = entry(gi); if (!d || d.length < 10) return null; const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (dv.getInt16(0) >= 0) { const g = parseSimple(d); return g ? { pts: g.pts, simple: g } : null; }
  if (depth > 8) return null; let p = 10, more = true; const pts = [], gids = []; let lastFlagAt = -1, ends = 10;
  while (more) { const fl = dv.getUint16(p), cg = dv.getUint16(p + 2); lastFlagAt = p; p += 4; let a, b; if (fl & 1) { a = dv.getInt16(p); b = dv.getInt16(p + 2); p += 4; } else { a = dv.getInt8(p); b = dv.getInt8(p + 1); p += 2; }
    let m = [1, 0, 0, 1]; const f2 = (o) => dv.getInt16(o) / 16384; if (fl & 8) { m = [f2(p), 0, 0, f2(p)]; p += 2; } else if (fl & 0x40) { m = [f2(p), 0, 0, f2(p + 2)]; p += 4; } else if (fl & 0x80) { m = [f2(p), f2(p + 2), f2(p + 4), f2(p + 6)]; p += 8; }
    gids.push(cg); const sub = glyphPoints(entry, cg, depth + 1); if (sub && fl & 2) for (const q of sub.pts) pts.push([m[0] * q[0] + m[2] * q[1] + a, m[1] * q[0] + m[3] * q[1] + b, q[2]]);
    else if (sub) return null; /* Punkt-auf-Punkt-Ausrichtung nutzt Ductus nicht */ more = !!(fl & 0x20); ends = p; }
  return { pts, gids, composite: { lastFlagAt, end: ends, hasInstr: !!(dv.getUint16(lastFlagAt) & 0x100) } };
}
// Knoten ↔ Punktnummer auch für zusammengesetzte Glyphen: je Komponente die Reihenfolge ihrer Glyphe (structMap), hintereinander
export function structMapAny(L, entry, gi, master = app.master, font = app.font, depth = 0) {
  const gp = glyphPoints(entry, gi); if (!gp || !L) return null; if (gp.simple) return structMap(L, gp.simple);
  if (L.paths.length || depth > 6 || gp.gids.length !== (L.components || []).length) return null;
  const map = new Map(); let ptBase = 0, ciBase = 0;
  gp.gids.forEach((cg, k) => { const RL = font.layer(L.components[k].ref, master); const sub = RL ? structMapAny(RL, entry, cg, master, font, depth + 1) : null; const sp = glyphPoints(entry, cg);
    if (sub) for (const [key, v] of sub) { const [a, b] = key.split(':'); map.set((+a + ciBase) + ':' + b, v + ptBase); }
    ptBase += sp ? sp.pts.length : 0; ciBase += RL ? ttPaths(RL, master, font).length : 0; });
  return map;
}

// Mehrere Punktpaare auf einmal (wie Glyphs): gewählte Punkte paarweise zu Stämmen, jeweils die schmalste Paarung zuerst.
// horiz = Stamm misst in y (waagrechter Stamm). Ursprung = unterer bzw. linker Punkt.
export function pairStems(L, sn, horiz) {
  const TP = ttPaths(L); const P = (k) => ttPt(TP, k); const c = horiz ? 1 : 0; const left = sn.slice(); const out = [];
  while (left.length >= 2) { let best = null, bd = Infinity;
    for (let i = 0; i < left.length; i++) for (let j = i + 1; j < left.length; j++) { const a = P(left[i]), b = P(left[j]); const d = Math.abs(b[c] - a[c]); if (d < 1) continue; const cost = d + 0.5 * Math.abs(b[1 - c] - a[1 - c]); if (cost < bd) { bd = cost; best = [i, j]; } }
    if (!best) break; const [i, j] = best; const a = left[i], b = left[j]; out.push(P(a)[c] <= P(b)[c] ? [a, b] : [b, a]); left.splice(j, 1); left.splice(i, 1); }
  return out.sort((x, y) => P(x[0])[c] - P(y[0])[c]);
}
// ---- Bearbeiten ----
function addTT(kind, dir) {
  const sn = ttSelNodes(); const L = activeLayer(); if (!L) return;
  if (kind === 'stem' && sn.length < 2) return toast('Select two points for a TrueType stem (or several pairs).', 'warn', 3000);
  if (kind === 'anchor' && !sn.length) return toast('Select one or more points to align to the pixel grid.', 'warn', 3000);
  const TP = ttPaths(L); const P = (k) => ttPt(TP, k);
  editLayer(kind === 'stem' ? 'Add TrueType Stem' : 'Add TrueType Align', (L2) => {
    L2.hints = L2.hints || [];
    const has = (h, o, t) => L2.hints.some((x) => x.tt === 'stem' && !!x.h === h && ((x.o[0] === o[0] && x.o[1] === o[1] && x.t[0] === t[0] && x.t[1] === t[1]) || (x.o[0] === t[0] && x.o[1] === t[1] && x.t[0] === o[0] && x.t[1] === o[1]))); /* FT3-145: keinen Stem doppelt */
    /* Handbuch: neue Stems ohne Rundung (No rounding ist die Vorgabe, FT3-162) */
    if (kind === 'stem' && sn.length === 2) { const a = P(sn[0]), b = P(sn[1]); const h = dir != null ? dir : Math.abs(b[1] - a[1]) >= Math.abs(b[0] - a[0]); if (!has(h, sn[0], sn[1])) L2.hints.push({ tt: 'stem', h, o: sn[0].slice(0, 2), t: sn[1].slice(0, 2), round: 4 }); }
    else if (kind === 'stem') { const h = dir != null ? dir : true; for (const [o, t] of pairStems(L, sn, h)) if (!has(h, o, t)) L2.hints.push({ tt: 'stem', h, o: o.slice(0, 2), t: t.slice(0, 2), round: 4 }); }
    else for (const k of sn) if (!L2.hints.some((h) => h.tt === 'anchor' && !!h.h === (dir != null ? dir : true) && h.o[0] === k[0] && h.o[1] === k[1])) L2.hints.push({ tt: 'anchor', h: dir != null ? dir : true, o: k.slice(0, 2) });
  });
}
// Interpolate: drei Punkte, der mittlere (entlang der Achse) wird zwischen den beiden äußeren eingepasst
function addInterpolate(dir) {
  const sn = ttSelNodes(); const L = activeLayer(); if (!L) return; if (sn.length !== 3) return toast('Select three points: the middle one is interpolated between the other two.', 'warn', 3000);
  const TP = ttPaths(L); const P = (k) => ttPt(TP, k); const ys = sn.map(P); const spanY = Math.max(...ys.map((a) => a[1])) - Math.min(...ys.map((a) => a[1])), spanX = Math.max(...ys.map((a) => a[0])) - Math.min(...ys.map((a) => a[0]));
  const h = dir != null ? dir : spanY >= spanX; const c = h ? 1 : 0;
  /* Handbuch: zwei schon berührte Punkte und ein unberührter (FT3-147) */
  const tch = []; for (const x of L.hints || []) { if (!x.tt || x.tt === 'delta' || !!x.h !== h) continue; for (const r of [x.o, x.t, x.p]) if (r) tch.push(r); }
  const isT = (k) => tch.some((r) => r[0] === k[0] && r[1] === k[1]); const T2 = sn.filter(isT), U = sn.filter((k) => !isT(k));
  if (T2.length !== 2 || U.length !== 1) return toast('Interpolate needs two touched points (with a ' + (h ? 'vertical' : 'horizontal') + ' instruction) and one untouched point.', 'warn', 3500);
  const [o, t] = T2.map((k) => k.slice(0, 2)).sort((a, b) => P(a)[c] - P(b)[c]);
  editLayer('Add TrueType Interpolate', (L2) => { (L2.hints = L2.hints || []).push({ tt: 'ip', h, o, t, p: U[0].slice(0, 2) }); });
}
/* Instructor (Handbuch): E legt senkrechte Deltas ohne Dialog an; eingestellt werden sie im Info-Feld (FT3-148/149) */
export function addDeltaDirect() {
  const sn = ttSelNodes(); if (!sn.length) return toast('Select the points for a delta.', 'warn', 2500); let last = -1;
  editLayer('Add TrueType Delta', (L2) => { L2.hints = L2.hints || []; for (const k of sn) { let i = L2.hints.findIndex((y) => y.tt === 'delta' && y.h && y.o[0] === k[0] && y.o[1] === k[1]); if (i < 0) { L2.hints.push({ tt: 'delta', h: true, o: k.slice(0, 2), d: {} }); i = L2.hints.length - 1; } last = i; } });
  if (last >= 0) { ttUI.sel = last; ttUI.multi.clear(); }
}
// Delta: Punkte bei einer Pixelgröße um Achtelpixel verschieben (Feinkorrektur nach dem Runden)
async function addDelta(dir) {
  const sn = ttSelNodes(); if (!sn.length) return toast('Select the points to shift at one pixel size.', 'warn', 3000);
  const { dialog } = await import('./main.js'); const S = app.settings.ttView || {};
  const r = await dialog('Add TrueType Delta', '<div class="fiGrid"><label class="fi"><span>Pixel size (ppem, 9–56)</span><input id="tdPpem" type="number" min="9" max="56" value="' + (S.ppem || 16) + '"></label>' +
    '<label class="fi"><span>Shift (pixels, steps of 1/8)</span><input id="tdShift" type="number" step="0.125" min="-1" max="1" value="0.25"></label>' +
    '</div><p class="ocHint">Deltas are vertical only (as in the TrueType Instructor).</p>', [{ label: 'Cancel' }, { label: 'Add', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const ppem = Math.round(+document.getElementById('tdPpem').value), v = Math.round(+document.getElementById('tdShift').value * 8) / 8, h = true; void dir;
  if (!(ppem >= 9 && ppem <= 56) || !v) return toast('Pixel size 9–56 and a shift other than 0, please.', 'warn');
  editLayer('Add TrueType Delta', (L2) => { L2.hints = L2.hints || []; for (const k of sn) { let x = L2.hints.find((y) => y.tt === 'delta' && !!y.h === h && y.o[0] === k[0] && y.o[1] === k[1]); if (!x) { x = { tt: 'delta', h, o: k.slice(0, 2), d: {} }; L2.hints.push(x); } x.d[ppem] = v; } });
}
export { addTT, addInterpolate, addDelta };
function removeTT() { editLayer('Remove TrueType Hints', (L) => { L.hints = (L.hints || []).filter((h) => !h.tt); }); }
const hasTT = (L) => !!(L && (L.hints || []).some((h) => h.tt));

// ---- Anzeige (in der TrueType-Pixelansicht) ----
// Abzeichen wie im TT-Instructor von Glyphs: Snap lila, Stem himmelblau, Shift dunkelblau, Interpolate grün, Delta orange;
// Hinweise der anderen Richtung blass (im Werkzeug), gewählter Hinweis hervorgehoben
export const TT_COL = { anchor: '#8a3fd1', stem: '#1f9ad6', shift: '#1f3fae', ip: '#1a9e75', delta: '#d9731a' };
export const ttUI = { sel: null, multi: new Set(), badges: [], dir: null, drag: null }; // dir: true = vertikal (y), false = horizontal (x); null = alle gleich stark
export function drawTTHints(ctx, L, T) {
  ttUI.badges = []; const hs = L.hints || []; if (!hs.some((h) => h.tt)) return; const TP = ttPaths(L); const pt = (k) => ttPt(TP, k);
  ctx.save(); ctx.font = '600 10px system-ui, "Segoe UI", sans-serif'; ctx.lineWidth = 1.5;
  { /* Handbuch F70: Anweisungen, deren Knoten fehlen, lassen sich nicht übersetzen – Hinweis oben links in Rot */ const bad = hs.filter((h) => h.tt && h.tt !== 'delta' && (!pt(h.o) || (h.t && !pt(h.t)) || (h.p && !pt(h.p)))).length + hs.filter((h) => h.tt === 'delta' && !pt(h.o)).length;
    ttUI.bad = bad; if (bad) { ctx.fillStyle = '#d62828'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText('⚠ Problem compiling TrueType instructions: ' + bad + ' instruction(s) point to missing nodes', 10, 10); } }
  const order = hs.map((h, k) => [h, k]).filter(([h]) => h.tt).sort((a, b) => (ttUI.dir == null ? 0 : (!!a[0].h === ttUI.dir) - (!!b[0].h === ttUI.dir)));
  for (const [h, k] of order) { const a = pt(h.o); if (!a) continue; const A = T(a); const col = h.tt === 'stem' && (h.round || 0) & 128 ? '#7a3fc4' : TT_COL[h.tt] || '#8a3fd1'; /* Triple-Gruppe lila (Handbuch) */ const dim = ttUI.dir != null && !!h.h !== ttUI.dir; const on = ttUI.sel === k || ttUI.multi.has(k);
    ctx.globalAlpha = dim ? 0.28 : 1; ctx.strokeStyle = col; ctx.fillStyle = col;
    let lab = '';
    if (h.tt === 'anchor') { lab = 'Snap'; ctx.beginPath(); ctx.arc(A[0], A[1], 5, 0, 7); ctx.stroke(); }
    else if (h.tt === 'delta') { lab = 'Δ ' + Object.entries(h.d || {}).map(([p, v]) => p + ':' + (v > 0 ? '+' : '') + v).join(' '); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(A[0] + (h.h ? 0 : 12), A[1] - (h.h ? 12 : 0)); ctx.stroke(); }
    else if (h.tt === 'ip') { const b = pt(h.t), q = pt(h.p); if (!b || !q) continue; const B = T(b), Q = T(q); lab = 'Interpolate'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(Q[0], Q[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.rect(Q[0] - 3.5, Q[1] - 3.5, 7, 7); ctx.stroke(); }
    else { const b = pt(h.t); if (!b) continue; const B = T(b); lab = h.tt === 'shift' ? 'Shift' : 'Stem ' + Math.round(Math.abs(h.h ? b[1] - a[1] : b[0] - a[0]));
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); const ang = Math.atan2(B[1] - A[1], B[0] - A[0]); // Pfeilspitze am Ziel
      ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(B[0] - 8 * Math.cos(ang - 0.4), B[1] - 8 * Math.sin(ang - 0.4)); ctx.lineTo(B[0] - 8 * Math.cos(ang + 0.4), B[1] - 8 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill(); }
    // Abzeichen
    const w = ctx.measureText(lab).width + 10, x = A[0] + 8, y = A[1] - 22; ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, 15, 7) : ctx.rect(x, y, w, 15); ctx.fill();
    if (on) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke(); ctx.strokeStyle = col; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 2.5, y - 2.5, w + 5, 20, 9) : ctx.rect(x - 2.5, y - 2.5, w + 5, 20); ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(lab, x + 5, y + 8); ctx.lineWidth = 1.5;
    if (!dim) ttUI.badges.push({ k, x, y, w, h: 15 }); }
  if (ttUI.drag && ttUI.drag.to) { const q = T(ttUI.drag.to); ctx.globalAlpha = 1; ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q[0], q[1], 7, 0, 7); ctx.stroke(); } /* FT3-156: Ziel beim Ziehen */
  ctx.restore();
}

// ---- Export: Bytecode in glyf schreiben ----
export function parseSimple(d) { // d: Uint8Array einer einfachen Glyphe → Punkte + Lage der Anweisungen
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength); const nc = dv.getInt16(0); if (nc <= 0) return null;
  const ends = []; for (let i = 0; i < nc; i++) ends.push(dv.getUint16(10 + 2 * i)); const n = ends[nc - 1] + 1; const il = dv.getUint16(10 + 2 * nc); let p = 12 + 2 * nc + il; const instrEnd = p;
  const flags = []; while (flags.length < n) { const f = d[p++]; flags.push(f); if (f & 8) { let r = d[p++]; while (r--) flags.push(f); } }
  const xs = [], ys = []; let v = 0; for (const f of flags) { if (f & 2) { const b = d[p++]; v += f & 16 ? b : -b; } else if (!(f & 16)) { v += dv.getInt16(p); p += 2; } xs.push(v); }
  v = 0; for (const f of flags) { if (f & 4) { const b = d[p++]; v += f & 32 ? b : -b; } else if (!(f & 32)) { v += dv.getInt16(p); p += 2; } ys.push(v); }
  return { nc, ends, il, instrStart: 12 + 2 * nc, instrEnd, end: p, pts: xs.map((x, i) => [x, ys[i], !!(flags[i] & 1)]) };
}
// Knoten ↔ TrueType-Punktnummer über die Reihenfolge (Kontur für Kontur, Startpunkt und Richtung per Formvergleich).
// So passen Hints aus einem Master auch auf Instanzen mit anderen Koordinaten (wie Glyphs: Hints werden übertragen).
export function structMap(L, g) {
  const cl = L.paths.map((P, ci) => [P, ci]).filter(([P]) => P.closed && P.pts.length >= 2); if (cl.length !== g.nc) return null;
  const map = new Map(); let s0 = 0;
  const norm = (ps) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of ps) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0); return ps.map(([x, y]) => [(x - x0) / w, (y - y0) / h]); };
  for (let k = 0; k < g.nc; k++) { const e = g.ends[k]; const on = []; for (let i = s0; i <= e; i++) if (g.pts[i][2]) on.push(i); s0 = e + 1;
    // Punkte, die nur beim Teilen in Quadratkurven entstehen, liegen genau in der Mitte ihrer beiden Off-Curve-Nachbarn
    { const st = k ? g.ends[k - 1] + 1 : 0, len = e - st + 1; const nb = (i, d) => g.pts[st + ((i - st + d) % len + len) % len];
      const real = on.filter((i) => { const a = nb(i, -1), b = nb(i, 1); return a[2] || b[2] || Math.abs(a[0] + b[0] - 2 * g.pts[i][0]) > 1 || Math.abs(a[1] + b[1] - 2 * g.pts[i][1]) > 1; });
      if (real.length === cl[k][0].pts.length) on.splice(0, on.length, ...real); }
    const [P, ci] = cl[k]; const n = P.pts.length, m = on.length; if (m < n) return null; // beim Umwandeln in Quadratkurven können Punkte dazukommen
    const A = norm(P.pts.map((q) => q.a)), B = norm(on.map((i) => g.pts[i])); const D = (i, j) => Math.hypot(A[i][0] - B[j][0], A[i][1] - B[j][1]);
    let best = null, bd = Infinity;
    for (const dir of [1, -1]) for (let r = 0; r < m; r++) { if (m > n && D(0, r) > 0.2) continue; let d = D(0, r), pos = 0; const seq = [r];
      for (let i = 1; i < n && d < bd; i++) { let bj = -1, bv = Infinity; for (let s = pos + 1; s <= Math.min(m - 1, pos + 1 + (m - n)); s++) { const v = D(i, ((r + dir * s) % m + m) % m); if (v < bv) { bv = v; bj = s; } } if (bj < 0) { d = Infinity; break; } d += bv; pos = bj; seq.push(((r + dir * bj) % m + m) % m); }
      if (dir === 1 && r === 0) d *= 0.5; /* gleiche Reihenfolge wie in Ductus bevorzugen (Formen der Instanzen weichen ab) */ if (d < bd && seq.length === n) { bd = d; best = seq; } }
    if (!best || bd / n > 0.6) return null; best.forEach((t, i) => map.set(ci + ':' + i, on[t])); }
  return map;
}
const push = (vals) => { const out = []; for (let i = 0; i < vals.length; i += 8) { const ch = vals.slice(i, i + 8); if (ch.every((v) => v < 256)) out.push(0xb0 + ch.length - 1, ...ch); else { out.push(0xb8 + ch.length - 1); for (const v of ch) out.push((v >> 8) & 255, v & 255); } } return out; };
export function compileGlyph(hints, idxOf, cvtIdx, zoneCvt, ovs, posOf, diagOf) {
  const code = []; let maxStack = 0;
  for (const axis of [true, false]) { const hs = hints.filter((h) => !!h.h === axis); if (!hs.length) continue; code.push(axis ? 0x00 : 0x01); // SVTCA y / x
    // in der Reihenfolge, in der sie angelegt wurden (wie Glyphs); Delta erst nach IUP
    // Rundung je Hint wie Glyphs (options): 0 Round, 1 Up, 2 Down, 4 None; ohne Angabe: Snap/Stem runden, Shift/Interpolate nicht
    const mode = (h, def) => { const r = h.round != null ? h.round & 7 : def; return r === 1 ? 0x7c : r === 2 ? 0x7d : r === 4 ? null : 0x18; }; // RUTG/RDTG/RTG; 3 = nur GDI ClearType: im Bytecode wie Round
    const wrap = (m, ops) => (m === 0x7c || m === 0x7d ? [m, ...ops, 0x18] : ops);
    for (const [hk, h] of hs.entries()) { const o = idxOf(h.o); if (o == null) continue;
      /* Diagonalen erhalten (Handbuch, TTFDontPreserveDiagonals aus): liegt der Punkt an einer schrägen Geraden, wandert er entlang dieser Linie (SFVTL), danach wieder entlang der Achse */
      const dg = (ref, ops) => { const d = diagOf && diagOf(ref, axis); const p = idxOf(ref); if (d == null || p == null) return ops; maxStack = Math.max(maxStack, 2); return [...push([p, d]), 0x08, ...ops, axis ? 0x04 : 0x05]; };
      if (h.tt === 'anchor') { const m = mode(h, 0); const cz = axis && zoneCvt ? zoneCvt(h) : null;
        if (cz != null) { const miap = wrap(m, [...push([o, cz]), m == null ? 0x3e : 0x3f]); // Snap in einer Zone: MIAP auf die Zonenkante (cvt), Überhang bleibt über der cut-in-Grenze
          if (ovs > 0) code.push(...dg(h.o, [0x4b, ...push([ovs]), 0x50, 0x58, 0xb8, 0x40, 0x00, 0x1d, ...miap, ...push([68]), 0x1d, 0x1b, ...miap, 0x59])); // unter ovs ppem: cut-in groß → immer flach
          else code.push(...dg(h.o, miap)); maxStack = Math.max(maxStack, 2); continue; }
        code.push(...dg(h.o, wrap(m, [...push([o]), m == null ? 0x2e : 0x2f]))); maxStack = Math.max(maxStack, 1); continue; } // Snap: MDAP[rnd]
      if (h.tt === 'delta') continue;
      if (h.tt === 'ip' || h.tt === 'shift') { const m = mode(h, 4); let tgt;
        if (h.tt === 'ip') { const b = idxOf(h.t), q = idxOf(h.p); if (b == null || q == null) continue; code.push(...push([o]), 0x11, ...push([b]), 0x12, ...push([q]), 0x39); tgt = q; } // Interpolate: SRP1/SRP2, IP
        else { const t = idxOf(h.t); if (t == null) continue; code.push(...push([o]), 0x11, ...push([t]), 0x33); tgt = t; } // Shift: SRP1, SHP[rp1]
        if (m != null) code.push(...wrap(m, [...push([tgt]), 0x2f])); maxStack = Math.max(maxStack, 1); continue; }
      const t = idxOf(h.t); if (t == null) continue; const c = cvtIdx(h); const m = h.stem === -1 ? null : mode(h, 0); /* No Stem: Abstand behalten, nicht runden */ const done = hs.slice(0, hk).some((x) => x.tt !== 'delta' && [x.tt === 'shift' || x.tt === 'ip' ? null : x.o, x.t, x.p].some((r) => r && idxOf(r) === o)); const cz = !done && axis && zoneCvt ? zoneCvt({ ...h, tt: 'anchor' }) : null; /* Handbuch F79: Stamm-Ursprung in einer Zone rastet an der Zone ein (MIAP) */ code.push(...(done ? [...push([o]), 0x10] : cz != null ? dg(h.o, [...push([o, cz]), 0x3f]) : dg(h.o, [...push([o]), 0x2f])), ...dg(h.t, wrap(m, [...push([t, c]), m == null ? 0xe9 : 0xed]))); maxStack = Math.max(maxStack, 2); } // Stem: MDAP + MIRP[min,rnd?,black]
    { /* Triple Hint (Handbuch): drei verbundene Stämme halten zueinander mindestens 1 px Abstand – Lücke messen (MD), bei < 64 den oberen Stamm um den Rest schieben (SHPIX) */
      const tri = hs.filter((h) => h.tt === 'stem' && (h.round || 0) & 128 && idxOf(h.o) != null && idxOf(h.t) != null);
      if (tri.length >= 2) { const P = (r) => (posOf ? posOf(r, axis) : null); const lo = (h) => { const a = P(h.o), b = P(h.t); return a && b ? Math.min(a, b) : 0; };
        const E = tri.map((h, i) => { const a = P(h.o), b = P(h.t); const ol = a == null || b == null || a <= b; return { lo: posOf ? lo(h) : i, bot: idxOf(ol ? h.o : h.t), top: idxOf(ol ? h.t : h.o) }; }).sort((x, y) => x.lo - y.lo);
        for (let i = 1; i < E.length; i++) { const A = E[i - 1], B = E[i]; code.push(...push([B.top, B.bot, B.bot, A.top]), 0x49, 0x20, ...push([64]), 0x50, 0x58, ...push([64]), 0x23, 0x61, ...push([2]), 0x17, 0x38, 0x1b, 0x21, 0x21, 0x21, 0x59); maxStack = Math.max(maxStack, 6); } } }
    code.push(axis ? 0x30 : 0x31); // IUP
    for (const h of hs) { if (h.tt !== 'delta') continue; const q = idxOf(h.o); if (q == null) continue; // Delta nach IUP: DELTAP1/2/3 (Basis 9 ppem, Schritt 1/8 px)
      for (const [pp, v] of Object.entries(h.d || {})) { const ppem = +pp, e = Math.max(-8, Math.min(8, Math.round(+v * 8))); if (!e || ppem < 9 || ppem > 56) continue; const band = Math.floor((ppem - 9) / 16);
        code.push(...push([(((ppem - 9) % 16) << 4) | (e < 0 ? e + 8 : e + 7), q, 1]), [0x5d, 0x71, 0x72][band]); maxStack = Math.max(maxStack, 3); } } }
  return { code, maxStack };
}
// gasp wie Glyphs: zwei Grenzen (Standard 8 und 20 ppem) → ohne Hinting/symmetrisch, Hinting, Hinting + symmetrisch
function gaspTable(v) {
  let R; if (v && !Array.isArray(v) && typeof v === 'object') R = Object.entries(v).map(([k, f]) => [+k, +f]).sort((a, b) => a[0] - b[0]);
  else { const a = (Array.isArray(v) ? v : [8, 20]).map(Number).filter((x) => x > 0).sort((x, y) => x - y); R = [[a[0] || 8, 0x0a], [a[1] || 20, 0x07], [0xffff, 0x0f]]; }
  if (!R.length || R[R.length - 1][0] !== 0xffff) R.push([0xffff, 0x0f]);
  const g = new Uint8Array(4 + 4 * R.length); const gv = new DataView(g.buffer); gv.setUint16(0, 1); gv.setUint16(2, R.length); R.forEach(([p, f], i) => { gv.setUint16(4 + 4 * i, p); gv.setUint16(6 + 4 * i, f); }); return g;
}
// Bytecode in einen glyf-Eintrag setzen (einfach: nach den Konturenden; zusammengesetzt: hinter der letzten Komponente)
function withProgram(d, gp, code) {
  if (gp.composite) { const cm = gp.composite; const nd = new Uint8Array(cm.end + 2 + code.length); nd.set(d.slice(0, cm.end), 0); const v = new DataView(nd.buffer); v.setUint16(cm.lastFlagAt, v.getUint16(cm.lastFlagAt) | 0x100); v.setUint16(cm.end, code.length); nd.set(code, cm.end + 2); return nd; }
  const g = gp.simple; const head = d.slice(0, g.instrStart - 2); const rest = d.slice(g.instrEnd, g.end); const nd = new Uint8Array(head.length + 2 + code.length + rest.length);
  nd.set(head, 0); new DataView(nd.buffer).setUint16(head.length, code.length); nd.set(code, head.length + 2); nd.set(rest, head.length + 2 + code.length); return nd;
}
export function stemValue(master) { return ttContext(master).stemVal; }
export function instructTTF(bytes, master) {
  const { flavor, tables } = readTables(bytes); if (!tables.glyf || !tables.loca) return { bytes, n: 0 };
  const f = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); const N = f.numGlyphs; const upm = f.unitsPerEm; const nice = niceNameResolver(app.font.glyphs);
  const hv = new DataView(tables.head.buffer, tables.head.byteOffset, tables.head.byteLength); const long = hv.getInt16(50) === 1; const lv = new DataView(tables.loca.buffer, tables.loca.byteOffset, tables.loca.byteLength);
  const off = (i) => (long ? lv.getUint32(4 * i) : 2 * lv.getUint16(2 * i));
  // gewählter Stamm (Glyphs: stem = Index in Font Info › Stems) → Wert dieses Masters
  const ctx = ttContext(master); const stemVal = ctx.stemVal; const zc = new Map(); // Zonen bekommen eigene cvt-Einträge (prep verschiebt sie um die Rundungsschwelle)
  const cvt = cvtValues(cpRaw('cvt Table')), zcv = []; /* Glyphs-Parameter cvt Table: diese Werte zuerst, eigene dahinter */ const stemCvt = new Map(); const cvtIdx = (h) => { const v = h._d; if (!stemCvt.has(v)) { stemCvt.set(v, cvt.length); cvt.push(v); } return stemCvt.get(v); };
  let n = 0, maxStack = 0, maxIns = 0; const warn = []; const noV = (() => { const v = cpRaw('Ignore Vertical Hints'); return v != null && v !== false && v !== 0 && v !== '0'; })();
  const glyphs = new Array(N); /* zuerst einfache, dann zusammengesetzte Glyphen: deren Punkte zählen über die schon ersetzten Komponenten */
  const entry = (i) => (i >= 0 && i < N ? glyphs[i] || tables.glyf.slice(off(i), off(i + 1)) : null); const lsbFix = new Map(); let maxPtsFix = 0, maxCtsFix = 0;
  const isComp = (i) => { const e = off(i + 1) - off(i) >= 10 ? new DataView(tables.glyf.buffer, tables.glyf.byteOffset + off(i), 2).getInt16(0) : 0; return e < 0; };
  const order = []; for (let i = 0; i < N; i++) if (!isComp(i)) order.push(i); for (let i = 0; i < N; i++) if (isComp(i)) order.push(i);
  for (const gi of order) {
    let d = tables.glyf.slice(off(gi), off(gi + 1)); const name = nice(f.glyphs.get(gi).name); const L = name && app.font.glyph(name) ? app.font.layer(name, master) : null;
    const hs = L ? (L.hints || []).filter((h) => h.tt && !(noV && !h.h)) : []; /* Ignore Vertical Hints: Hints in x-Richtung (senkrechte Stämme) weglassen */
    if (!hs.length && L && L.ttProgram && (d.length >= 12 || L.ttProgram.glyf)) { /* auch leere Glyphen (z. B. ein einzelner Punkt als Bezug) */ /* Anweisungen aus einer importierten TTF */
      const TPg = L.ttProgram; let done = false;
      if (TPg.glyf && !(L.components || []).length && app.font.masters.length === 1 && pathSig(L.paths) === TPg.sig) { /* Umriss unverändert: die Originalglyphe (Quadratkurven + Anweisungen) unverändert zurück */
        try { const og = fromB64(TPg.glyf); if (og.length >= 10) { d = og; lsbFix.set(gi, new DataView(og.buffer).getInt16(2)); done = true; n++; const gq = parseSimple(og); if (gq) maxIns = Math.max(maxIns, gq.il); maxPtsFix = Math.max(maxPtsFix, gq ? gq.pts.length : 0); maxCtsFix = Math.max(maxCtsFix, gq ? gq.nc : 0); } } catch (e) { done = false; } }
      if (!done && TPg.asm) { const gp = glyphPoints(entry, gi); let code = null; try { code = gp && gp.pts.length === +TPg.pts ? assemble(TPg.asm) : null; } catch (e) { code = null; } /* sonst: gleiche Punktzahl → Anweisungen auf die neuen Punkte */
        if (!code) warn.push(name + ': imported TrueType instructions left out (outline changed)');
        else { d = withProgram(d, gp, code); n++; maxIns = Math.max(maxIns, code.length); } } }
    if (hs.length && d.length) { const gp = glyphPoints(entry, gi); const g = gp && (gp.simple || gp);
      if (g) { const on = g.pts.map((p, i) => [p, i]).filter(([p]) => p[2]); const TP = ttPaths(L, master); const nodes = (k) => ttPt(TP, k);
        // Versatz zwischen Zeichnung und Datei (z. B. Seitenabstand-Ausgleich) über die linkeste Kante schätzen
        let mx = Infinity; for (const P of TP) for (const q of P.pts) mx = Math.min(mx, q.a[0]); const tx = Math.min(...g.pts.filter((p) => p[2]).map((p) => p[0])); const dx = isFinite(mx) ? tx - mx : 0; const tol = upm * 0.004 + 0.6;
        const smap = structMapAny(L, entry, gi, master);
        const idxOf = (k) => { const a = nodes(k); if (!a) return null; const sk = smap && smap.get(k[0] + ':' + k[1]); let best = null, bd = Infinity; for (const [p, i] of on) { const dd = Math.hypot(p[0] - a[0] - dx, p[1] - a[1]); if (dd < bd) { bd = dd; best = i; } } return bd <= tol ? best : sk != null ? sk : null; }; /* gleiche Koordinate (Master) zuerst, sonst Punktreihenfolge (Instanz) */
        for (const h of hs) if (h.tt === 'stem') { const a = nodes(h.o), b = nodes(h.t); const sd = h.stem != null && h.stem >= 0 ? ctx.stems[h.stem] : null; const sv = sd && forGlyph(sd, name) ? stemVal(h.stem) : 0; /* Stamm mit Glyphenfilter gilt nur für passende Glyphen, sonst Auto */ h._d = sv > 0 ? Math.round(sv) : a && b ? Math.round(Math.abs(h.h ? b[1] - a[1] : b[0] - a[0])) : 0; }
        const missing = hs.filter((h) => idxOf(h.o) == null || (h.t && idxOf(h.t) == null) || (h.p && idxOf(h.p) == null)).length; if (missing) warn.push('Problem compiling TrueType instructions in “' + name + '”: ' + missing + ' instruction(s) point to nodes that are not in the exported outline, so they were left out.'); /* Handbuch F70 */
        const zoneCvt = (h) => { const a = nodes(h.o); const z = a && zoneFor(ctx, h, a[1], name); if (!z) return null; if (!zc.has(z.name)) { zc.set(z.name, cvt.length); cvt.push(Math.round(z.pos)); zcv.push(z); } return zc.get(z.name); };
        const c = compileGlyph(hs, idxOf, cvtIdx, zoneCvt, ctx.ovs, (k, y) => { const a = nodes(k); return a ? a[y ? 1 : 0] : null; }, ctx.noDiag ? null : (k, y) => { /* Nachbarpunkt auf einer schrägen Geraden (10°–80°) */ const P = TP[k[0]]; if (!P) return null; const n = P.pts.length; const q = P.pts[k[1]]; if (!q) return null; const st = (A, B) => A.r[0] === A.a[0] && A.r[1] === A.a[1] && B.l[0] === B.a[0] && B.l[1] === B.a[1];
          let best = null, bl = 0; for (const j of [k[1] - 1, k[1] + 1]) { if (P.closed === false && (j < 0 || j >= n)) continue; const jj = (j + n) % n; const r = P.pts[jj]; const line = j < k[1] ? st(r, q) : st(q, r); if (!line) continue; const dx = r.a[0] - q.a[0], dy = r.a[1] - q.a[1]; const ang = Math.abs(Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI); const len = Math.hypot(dx, dy); if (ang < 10 || ang > 80 || len < 4) continue; if (len > bl) { bl = len; best = jj; } }
          return best == null ? null : idxOf([k[0], best]); }); for (const h of hs) delete h._d;
        if (c.code.length && gp.composite) { const cm = gp.composite; const nd = new Uint8Array(cm.end + 2 + c.code.length); nd.set(d.slice(0, cm.end), 0); const ndv = new DataView(nd.buffer); /* WE_HAVE_INSTRUCTIONS an der letzten Komponente, Bytecode dahinter */
          ndv.setUint16(cm.lastFlagAt, ndv.getUint16(cm.lastFlagAt) | 0x100); ndv.setUint16(cm.end, c.code.length); nd.set(c.code, cm.end + 2); d = nd; n++; maxStack = Math.max(maxStack, c.maxStack); maxIns = Math.max(maxIns, c.code.length); }
        else if (c.code.length) { const head = d.slice(0, g.instrStart - 2); const rest = d.slice(g.instrEnd, g.end); /* ohne alte Füllbytes */ const nd = new Uint8Array(head.length + 2 + c.code.length + rest.length);
          nd.set(head, 0); new DataView(nd.buffer).setUint16(head.length, c.code.length); nd.set(c.code, head.length + 2); nd.set(rest, head.length + 2 + c.code.length); d = nd; n++; maxStack = Math.max(maxStack, c.maxStack); maxIns = Math.max(maxIns, c.code.length); } } }
    glyphs[gi] = d;
  }
  if (!n) return { bytes, n: 0, warnings: warn };
  // glyf + loca (lang) neu, cvt, maxp, gasp
  let size = 0; const offs = []; for (const d of glyphs) { offs.push(size); size += d.length + ((4 - (d.length % 4)) % 4); } offs.push(size);
  const glyf = new Uint8Array(size); glyphs.forEach((d, i) => glyf.set(d, offs[i])); const loca = new Uint8Array(4 * (N + 1)); const ldv = new DataView(loca.buffer); offs.forEach((o, i) => ldv.setUint32(4 * i, o));
  if (lsbFix.size && tables.hmtx && tables.hhea) { /* Originalglyphen: linker Rand = xMin der Glyphe (sonst verschiebt der Rasterer) */ tables.hmtx = tables.hmtx.slice(); const nH = new DataView(tables.hhea.buffer, tables.hhea.byteOffset).getUint16(34); const mv = new DataView(tables.hmtx.buffer);
    for (const [gi, x] of lsbFix) { const o = gi < nH ? 4 * gi + 2 : 4 * nH + 2 * (gi - nH); if (o + 2 <= tables.hmtx.length) mv.setInt16(o, x); } }
  if ((maxPtsFix || maxCtsFix) && tables.maxp && tables.maxp.length >= 32) { tables.maxp = tables.maxp.slice(); const m = new DataView(tables.maxp.buffer); m.setUint16(6, Math.max(m.getUint16(6), maxPtsFix)); m.setUint16(8, Math.max(m.getUint16(8), maxCtsFix)); }
  tables.glyf = glyf; tables.loca = loca; tables.head = tables.head.slice(); new DataView(tables.head.buffer).setInt16(50, 1);
  /* Zone mit „Align“ (Handbuch F44): Abstand zur Zielzone gerundet und auf die Zone angewandt – Zielzone braucht dafür einen cvt-Eintrag */
  const alignOf = []; for (const z of [...zcv]) { if (!z.align) continue; const tz = (ctx.zones || []).find((x) => x.name === z.align && x !== z); if (!tz) continue; if (!zc.has(tz.name)) { zc.set(tz.name, cvt.length); cvt.push(Math.round(tz.pos)); zcv.push(tz); } alignOf.push([zc.get(z.name), zc.get(tz.name)]); }
  const cv = new Uint8Array(2 * cvt.length); const cdv = new DataView(cv.buffer); cvt.forEach((v, i) => cdv.setInt16(2 * i, v)); if (cv.length) tables['cvt '] = cv; else delete tables['cvt ']; // leere cvt lehnt OTS ab
  if (tables.maxp && tables.maxp.length >= 32) { tables.maxp = tables.maxp.slice(); const m = new DataView(tables.maxp.buffer); if (m.getUint16(14) < 1) m.setUint16(14, 1); /* maxZones */ m.setUint16(24, Math.max(m.getUint16(24), maxStack + 4)); m.setUint16(26, Math.max(m.getUint16(26), maxIns)); }
  // prep: Mindestabstand (TTMinimumDistance) und Rundungsschwelle der Zonen (TTZoneRoundingThreshold, xHeight doppelt)
  { const pr = [...push([Math.max(0, Math.round(ctx.minDist * 64))]), 0x1a]; if (ctx.famThr > 0) zc.forEach((k, name) => { const z = zcv.find((x) => x.name === name); if (z && z.fpos != null && Math.round(z.fpos) !== Math.round(z.pos)) pr.push(0x4b, ...push([Math.round(ctx.famThr)]), 0x50, 0x58, ...push([k, Math.round(z.fpos)]), 0x70, 0x59); }); /* Familienzonen unter TTFFamilyZonesThreshold: cvt = Familienwert (WCVTF) */ zc.forEach((k, name) => { const z = zcv.find((x) => x.name === name); const t = Math.round(zoneThr(ctx, z) * 64); if (t > 0) pr.push(...push([k, k]), 0x45, ...push([t]), 0x60, 0x44); });
    /* Deltas der Zonen und Stämme (Font Info, FT3-176): bei genau dieser Pixelgröße den cvt-Wert auf- bzw. abrunden; Stamm-Deltas wie in Glyphs nur für ClearType (GETINFO Bit 6) */
    const dl = (k, D, ct) => { for (const [v, r] of Object.entries(D || {})) { if (!+r || !(+v > 0)) continue; pr.push(...push([+v]), 0x4b, 0x54, 0x58); if (ct) pr.push(...push([64]), 0x88, 0x58); /* GETINFO 64 → Bit 13 = ClearType */ pr.push(...push([k, k]), 0x45, +r > 0 ? 0x7c : 0x7d, 0x68, 0x18, 0x44); if (ct) pr.push(0x59); pr.push(0x59); } };
    for (const [k, t] of alignOf) pr.push(...push([k, k]), 0x45, ...push([t]), 0x45, 0x61, 0x68, ...push([t]), 0x45, 0x68, 0x60, 0x44); /* cvt[k] = rund(cvt[Ziel]) + rund(cvt[k] − cvt[Ziel]) */
    zc.forEach((k, nm) => { const z = zcv.find((x) => x.name === nm); if (z && z.deltas) dl(k, z.deltas, false); });
    for (const sd of ctx.stems || []) if (sd.deltas) { const k = stemCvt.get(Math.round(+sd.width || 0)); if (k != null) dl(k, sd.deltas, true); } const ext = cpRaw('prep Table Assembly'); if (ext) pr.push(...assemble(ext)); tables.prep = new Uint8Array(pr); }
  tables.gasp = gaspTable(ctx.gasp);
  return { bytes: writeTables(flavor, tables), n, warnings: warn };
}

export function registerTTInstruct() {
  window.__ffTTI = { instructTTF, applyTTTables, assemble };
  const E = () => !!activeGlyphName();
  cmd('addTTStem', 'Path', 'Add TrueType Stem', '', () => addTT('stem'), { enabled: E, syn: 'truetype instructor stem hint ttstem manual hinting' });
  cmd('addTTAnchor', 'Path', 'Add TrueType Align', '', () => addTT('anchor'), { enabled: E, syn: 'truetype instructor align anchor round grid ttanchor manual hinting' });
  cmd('addTTInterpolate', 'Path', 'Add TrueType Interpolate', '', addInterpolate, { enabled: E, syn: 'truetype instructor interpolate ip manual hinting' });
  cmd('addTTDelta', 'Path', 'Add TrueType Delta…', '', addDelta, { enabled: E, syn: 'truetype instructor delta shift ppem manual hinting' });
  cmd('removeTTHints', 'Path', 'Remove TrueType Hints', '', removeTT, { enabled: () => hasTT(activeLayer()), hideDisabled: true });
}
