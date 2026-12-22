// Ductus – extra drawing tools: Pencil, Primitives (rectangle/oval), Rotate, Scale, Knife, Measurement
import { app, curTab, changed, activeGlyphName, activeLayer, snapshotLayer, recordLayer, toast, saveSettings } from './app.js';
import { dialog } from './main.js';
import { snapYs, evApi } from './editview.js';
import { clone, bezPt, pathsBounds, transformPath, compMatrix } from './model.js';
import { segOf, insertNode, isLine, sub, add, mul, len } from './geom.js';

const round = (x, g) => (g ? Math.round(x / g) * g : Math.round(x * 100) / 100);
const grid = () => gridStep();
import { gridStep } from './textline.js';
import { italicAngle } from './nodeview.js';
const snapP = (p) => [round(p[0], grid()), round(p[1], grid())];
/* Primitives rasten zusätzlich an den Metriklinien ein (Grundlinie, x-Höhe, Versalhöhe …), wenn nah genug (8 px) */
const snapM = (p, sc) => { const q = snapP(p); if (app.settings.metricMagnet === false) return q; let best = null; for (const y of snapYs()) if (Math.abs(p[1] - y) * (sc || 1) < 8 && (best == null || Math.abs(p[1] - y) < Math.abs(p[1] - best))) best = y; return best == null ? q : [q[0], best]; };

let D = null; // current drag
/* Ursprung von Rotate/Scale (per Klick gesetzt); gilt, solange die Auswahl gleich bleibt */
let origin = null; const selSig = () => activeGlyphName() + '|' + app.master; /* bleibt, bis woanders geklickt wird (auch bei neuer Auswahl) */
const originNow = () => (origin && origin.sig === selSig() ? origin.p : null);
export const toolOrigin = () => originNow();
/* Primitives: einmal klicken öffnet die Maßeingabe (wie Glyphs); die Form beginnt unten links am Klickpunkt */
async function shapeDialog(at) {
  const oval = app.settings.shapeKind === 'oval'; const last = app.settings.shapeSize || [100, 100];
  const r = await dialog(oval ? 'Oval' : 'Rectangle', '<div class="ocGrid"><label>Width</label><input type="number" id="shW" value="' + last[0] + '"><label>Height</label><input type="number" id="shH" value="' + last[1] + '"></div>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const w = +document.getElementById('shW').value, h = +document.getElementById('shH').value; if (!(w > 0) || !(h > 0)) return;
  app.settings.shapeSize = [w, h]; saveSettings();
  const name = activeGlyphName(); const before = snapshotLayer(name, app.master); const L = activeLayer(); if (!L) return;
  L.paths.push(shapePath(at, [at[0] + w, at[1] + h], oval)); app.sel.clear(); L.paths[L.paths.length - 1].pts.forEach((_, i) => app.sel.add('n:' + (L.paths.length - 1) + ':' + i));
  recordLayer(oval ? 'Oval' : 'Rectangle', name, app.master, before); changed('layer');
}

// ---------- shared helpers ----------
function selNodeSet() { const s = new Set(); for (const k of app.sel) { const a = k.split(':'); if (a[0] === 'n') s.add(a[1] + ':' + a[2]); } return s; }
function selCenter(L) {
  const ns = selNodeSet(); const pts = [];
  L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (!ns.size || ns.has(ci + ':' + i)) pts.push(q.a); }));
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
function transformFrom(L, orig, fn) {
  const ns = selNodeSet(); const all = !ns.size;
  L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (all || ns.has(ci + ':' + i)) { const o = orig.paths[ci].pts[i]; q.a = snapP(fn(o.a)); q.l = snapP(fn(o.l)); q.r = snapP(fn(o.r)); } }));
  if (all) { L.anchors.forEach((a, k) => { const o = orig.anchors[k]; const p = fn([o.x, o.y]); a.x = Math.round(p[0]); a.y = Math.round(p[1]); }); L.components.forEach((c, k) => { const o = orig.components[k]; const p = fn([+o.x || 0, +o.y || 0]); c.x = Math.round(p[0]); c.y = Math.round(p[1]); }); }
}
function begin(label, extra) { const name = activeGlyphName(); if (!name) return null; const L = activeLayer(); return Object.assign({ label, name, master: app.master, before: snapshotLayer(name, app.master), orig: clone(L) }, extra); }
function commit() { if (D && D.before) recordLayer(D.label, D.name, D.master, D.before); D = null; changed('layer'); }

// ---------- line × outline intersections (for Knife and Measurement) ----------
function lineHits(P, a, b) {
  const out = []; const n = P.pts.length; const segs = P.closed ? n : n - 1;
  const d = sub(b, a); const L2 = d[0] * d[0] + d[1] * d[1]; if (!L2) return out;
  const side = (p) => (p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0];
  const along = (p) => ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2;
  for (let i = 0; i < segs; i++) {
    let s = segOf(P, i); if (isLine(s)) s = [s[0], add(s[0], mul(sub(s[3], s[0]), 1 / 3)), add(s[0], mul(sub(s[3], s[0]), 2 / 3)), s[3]]; // linear t for straight lines (matches insertNode)
    const N = 60; let pt = bezPt(...s, 0), ps = side(pt);
    for (let k = 1; k <= N; k++) {
      const t1 = k / N, p1 = bezPt(...s, t1), s1 = side(p1);
      if ((ps < 0 && s1 > 0) || (ps > 0 && s1 < 0) || s1 === 0) {
        let lo = (k - 1) / N, hi = t1, slo = ps;
        for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2, sm = side(bezPt(...s, m)); if ((slo <= 0) === (sm <= 0)) { lo = m; slo = sm; } else hi = m; }
        const t = (lo + hi) / 2, p = bezPt(...s, t), u = along(p);
        if (u >= 0 && u <= 1 && !(t > 0.9999 && i < segs - 1)) out.push({ seg: i, t, p, u });
      }
      ps = s1;
    }
  }
  return out;
}

// ---------- Knife: cut paths along a line ----------
// Like Glyphs: open paths are split at every crossing; closed paths (including counters, e.g. the O) are cut
// into new closed shapes. Crossings are paired in order along the knife line; each pair becomes a straight cut edge.
function splitAtHits(P, hits) {
  const Q = clone(P); const bySeg = new Map(); for (const h of hits) { if (!bySeg.has(h.seg)) bySeg.set(h.seg, []); bySeg.get(h.seg).push(h); }
  const idx = []; // [index of new node, hit]
  for (const seg of [...bySeg.keys()].sort((x, y) => y - x)) {
    const hs = bySeg.get(seg).sort((x, y) => y.t - x.t); let tEnd = 1;
    for (const h of hs) { insertNode(Q, seg, h.t / tEnd); tEnd = h.t; }
    for (const e of idx) e[0] += hs.length;
    hs.slice().reverse().forEach((h, k) => idx.push([seg + 1 + k, h]));
  }
  idx.sort((x, y) => x[0] - y[0]); for (const [k] of idx) { const q = Q.pts[k]; q.smooth = false; const d = sub(snapP(q.a), q.a); q.a = add(q.a, d); q.l = add(q.l, d); q.r = add(q.r, d); }
  return { Q, idx };
}
function knife(L, a, b) {
  const out = []; const cut = []; let cuts = 0; const ends = []; // ends: {pi, k, u}
  L.paths.forEach((P, pi) => {
    const hits = lineHits(P, a, b).filter((h) => h.t > 1e-4 && h.t < 1 - 1e-4);
    if (!hits.length) { out.push(P); return; }
    const { Q, idx } = splitAtHits(P, hits);
    if (!P.closed) { let start = 0; for (const [k] of idx) { out.push({ closed: false, pts: clone(Q.pts.slice(start, k + 1)) }); start = k; } out.push({ closed: false, pts: clone(Q.pts.slice(start)) }); cuts += idx.length; return; }
    cut.push({ pi, Q, idx: idx.map((e) => e[0]) }); for (const [k, h] of idx) ends.push({ c: cut.length - 1, k, u: h.u });
  });
  if (ends.length % 2) { for (const c of cut) out.push(L.paths[c.pi]); }
  else if (ends.length) {
    ends.sort((x, y) => x.u - y.u); const key = (e) => e.c + ':' + e.k; const partner = new Map();
    for (let i = 0; i < ends.length; i += 2) { partner.set(key(ends[i]), ends[i + 1]); partner.set(key(ends[i + 1]), ends[i]); }
    // arcs: from each cut node to the next one along its path
    const arcFrom = new Map();
    cut.forEach((C, ci) => C.idx.forEach((k, j) => { const k2 = C.idx[(j + 1) % C.idx.length]; const n = C.Q.pts.length; const pts = []; let i = k; for (;;) { pts.push(C.Q.pts[i]); if (i === k2 && pts.length > 1) break; i = (i + 1) % n; if (pts.length > n + 1) break; } arcFrom.set(ci + ':' + k, { pts, end: { c: ci, k: k2 } }); }));
    const used = new Set();
    for (const [start] of arcFrom) {
      if (used.has(start)) continue; const loop = []; let cur = start, guard = 0;
      while (!used.has(cur) && guard++ < 1000) {
        used.add(cur); const arc = arcFrom.get(cur); if (!arc) break; const seg = clone(arc.pts);
        seg[0].l = seg[0].a.slice(); seg[seg.length - 1].r = seg[seg.length - 1].a.slice(); loop.push(...seg);
        const pe = partner.get(arc.end.c + ':' + arc.end.k); if (!pe) break; cur = pe.c + ':' + pe.k;
      }
      if (loop.length > 2) out.push({ closed: true, pts: loop });
    }
    cuts += ends.length / 2;
  }
  L.paths = out;
  return cuts;
}

// ---------- Pencil: freehand stroke → smooth curve with few points ----------
function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice(); const [a, b] = [pts[0], pts[pts.length - 1]]; const d = sub(b, a); const l = len(d) || 1;
  let mi = 0, md = 0; for (let i = 1; i < pts.length - 1; i++) { const dist = Math.abs((pts[i][0] - a[0]) * d[1] - (pts[i][1] - a[1]) * d[0]) / l; if (dist > md) { md = dist; mi = i; } }
  if (md <= eps) return [a, b]; return rdp(pts.slice(0, mi + 1), eps).slice(0, -1).concat(rdp(pts.slice(mi), eps));
}
function openEnds(L, p, tol) { let best = null, bd = tol; L.paths.forEach((P, ci) => { if (P.closed || P.pts.length < 1 || P.locked) return; for (const [i, atEnd] of [[0, false], [P.pts.length - 1, true]]) { const d = len(sub(P.pts[i].a, p)); if (d <= bd) { bd = d; best = { ci, atEnd }; } } }); return best; }
const revPath = (P) => { P.pts = P.pts.slice().reverse().map((q) => ({ ...q, l: q.r, r: q.l })); };
function extendPath(L, { ci, atEnd }, raw, scale, tol) {
  const P = L.paths[ci]; if (!atEnd) revPath(P); const end = P.pts[P.pts.length - 1]; const pts = [end.a.slice(), ...raw.slice(1)];
  const N = pencilPath(pts, false, scale); const first = N.pts.shift(); end.r = first.r; end.smooth = P.pts.length > 1;
  /* endet der Strich am anderen Ende desselben Pfads: Pfad schließen */
  const last = N.pts[N.pts.length - 1]; if (N.pts.length > 1 && last && len(sub(last.a, P.pts[0].a)) <= tol) { const st = P.pts[0]; st.l = last.l; st.smooth = true; N.pts.pop(); P.pts.push(...N.pts); P.closed = true; }
  else P.pts.push(...N.pts);
}
function pencilPath(raw, closed, scale) {
  const eps = Math.max(2, 3 / scale); let pts = rdp(raw, eps); if (closed && pts.length > 2) pts.pop();
  const n = pts.length; const P = { closed, pts: pts.map((p) => ({ a: snapP(p), l: snapP(p), r: snapP(p), smooth: true })) };
  for (let i = 0; i < n; i++) {
    const prev = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], next = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const tan = mul(sub(next, prev), 1 / 6); if (!closed && (i === 0 || i === n - 1)) { P.pts[i].smooth = false; }
    if (closed || i > 0) P.pts[i].l = snapP(sub(pts[i], tan)); if (closed || i < n - 1) P.pts[i].r = snapP(add(pts[i], tan));
  }
  if (!closed) { P.pts[0].l = P.pts[0].a.slice(); P.pts[n - 1].r = P.pts[n - 1].a.slice(); }
  return P;
}

// ---------- Primitives ----------
function shapePath(a, b, oval, fromCenter, square) {
  let w = b[0] - a[0], h = b[1] - a[1]; if (square) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; }
  let x0 = a[0], y0 = a[1], x1 = a[0] + w, y1 = a[1] + h; if (fromCenter) { x0 = a[0] - w; y0 = a[1] - h; }
  const [l, r, bo, t] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)];
  const N = (p) => ({ a: snapP(p), l: snapP(p), r: snapP(p), smooth: false });
  if (!oval) return { closed: true, pts: [N([l, bo]), N([r, bo]), N([r, t]), N([l, t])] }; /* Handbuch: Außenpfade gegen den Uhrzeigersinn, Start unten links */
  const cx = (l + r) / 2, cy = (bo + t) / 2, rx = (r - l) / 2, ry = (t - bo) / 2, k = 0.5523;
  const S = (p, hl, hr) => ({ a: snapP(p), l: snapP(hl), r: snapP(hr), smooth: true });
  // counter-clockwise like outer contours in PostScript order reversed → clockwise for outer (TrueType-style handled on export)
  return { closed: true, pts: [S([cx, t], [cx + rx * k, t], [cx - rx * k, t]), S([l, cy], [l, cy + ry * k], [l, cy - ry * k]), S([cx, bo], [cx - rx * k, bo], [cx + rx * k, bo]), S([r, cy], [r, cy - ry * k], [r, cy + ry * k])] };
}

// ---------- public: pointer handlers ----------
// Pixel-Werkzeug (Variante des Pencil, src/pixeltool.js) hängt sich hier ein
export const pixelHooks = { on: () => false, down: null, move: null, up: null };
export const EXTRA_TOOLS = new Set(['pencil', 'shape', 'rotate', 'scale', 'knife', 'measure', 'annotate']);
// Weitere Werkzeuge aus eigenen Modulen (z. B. hinttool.js): toolHooks[id] = { down, move, up, draw }
export const toolHooks = {};
export function toolDown(e, p, scale) {
  if (toolHooks[app.tool]) return toolHooks[app.tool].down(e, p, scale);
  if (app.tool === 'pencil' && pixelHooks.on()) return pixelHooks.down(e, p);
  const tool = app.tool; const L = activeLayer(); if (!L) return;
  if (tool === 'annotate') return; /* Anmerkungen: editextras.js */
  if (tool === 'pencil') { D = begin('Pencil', { pts: [p] }); return; }
  if (tool === 'shape') { D = begin(app.settings.shapeKind === 'oval' ? 'Oval' : 'Rectangle', { a: snapM(p, scale), b: snapM(p, scale), s0: scale }); L.paths.push(shapePath(D.a, D.b, app.settings.shapeKind === 'oval')); D.ci = L.paths.length - 1; return; }
  /* Handbuch: Klick setzt den Ursprung, Klicken und Ziehen dreht/skaliert die Auswahl um ihn (ohne gesetzten Ursprung: Auswahlmitte) */
  if (tool === 'rotate' || tool === 'scale') { if (!app.sel.size) { D = { kind: 'origin', start: p, s0: scale, moved: false }; return; } /* Handbuch: wirkt auf die Auswahl; ohne Auswahl setzt ein Klick nur den Ursprung */ const c = originNow() || selCenter(L); if (!c) return; D = begin(tool === 'rotate' ? 'Rotate' : 'Scale', { c, start: p, s0: scale, moved: false }); return; }
  if (tool === 'knife' || tool === 'measure') { D = { kind: tool, a: p, b: p }; return; }
}
export function toolMove(e, p) {
  if (toolHooks[app.tool]) return toolHooks[app.tool].move(e, p);
  if (app.tool === 'pencil' && pixelHooks.on()) return pixelHooks.move(e, p);
  if (!D) return false; const L = activeLayer(); if (!L) return false;
  if (app.tool === 'pencil') { D.pts.push(p); return true; }
  if (app.tool === 'shape') { D.last = p; D.maxPx = Math.max(D.maxPx || 0, len(sub(p, D.a)) * D.s0);
    if (D.space) { const d = sub(p, D.space.p); D.a = snapM(add(D.space.a, d), D.s0); D.b = add(D.a, sub(D.space.b, D.space.a)); } /* HS3-029: Leertaste beim Aufziehen verschiebt die Form */
    else D.b = snapM(p, D.s0); D.mods = [e.altKey, e.shiftKey]; L.paths[D.ci] = shapePath(D.a, D.b, app.settings.shapeKind === 'oval', e.altKey, e.shiftKey); changed('layer'); return true; }
  if (D.kind === 'origin') { if (!D.moved && len(sub(p, D.start)) * (D.s0 || 1) >= 4) { D.moved = true; toast('Select the points, paths or components to transform first.', 'info', 2200); } return false; }
  if ((app.tool === 'rotate' || app.tool === 'scale') && !D.moved) { if (len(sub(p, D.start)) * (D.s0 || 1) < 4) return false; D.moved = true; }
  if (app.tool === 'rotate') {
    let ang = Math.atan2(p[1] - D.c[1], p[0] - D.c[0]) - Math.atan2(D.start[1] - D.c[1], D.start[0] - D.c[0]);
    if (e.shiftKey) ang = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2); /* Handbuch: Umschalt = 90°-Schritte */ D.angle = ang;
    const co = Math.cos(ang), si = Math.sin(ang); transformFrom(L, D.orig, (q) => [D.c[0] + (q[0] - D.c[0]) * co - (q[1] - D.c[1]) * si, D.c[1] + (q[0] - D.c[0]) * si + (q[1] - D.c[1]) * co]); changed('layer'); return true;
  }
  if (app.tool === 'scale') {
    const dx0 = D.start[0] - D.c[0], dy0 = D.start[1] - D.c[1]; let sx = Math.abs(dx0) > 2 ? (p[0] - D.c[0]) / dx0 : 1, sy = Math.abs(dy0) > 2 ? (p[1] - D.c[1]) / dy0 : 1;
    if (e.shiftKey) { const m = len(sub(p, D.c)) / (len(sub(D.start, D.c)) || 1); sx = sy = m; } D.sx = sx; D.sy = sy;
    transformFrom(L, D.orig, (q) => [D.c[0] + (q[0] - D.c[0]) * sx, D.c[1] + (q[1] - D.c[1]) * sy]); changed('layer'); return true;
  }
  if (D.kind === 'knife' || D.kind === 'measure') { D.b = e.shiftKey ? (D.kind === 'measure' ? (Math.abs(p[0] - D.a[0]) >= Math.abs(p[1] - D.a[1]) ? [p[0], D.a[1]] : [D.a[0], p[1]]) : constrain(D.a, p)) : p; /* Messen wie Glyphs: Umschalt = waagrecht/senkrecht */ changed('view'); return true; }
  return false;
}
function constrain(a, p) { const d = sub(p, a); const ang = Math.round(Math.atan2(d[1], d[0]) / (Math.PI / 4)) * (Math.PI / 4); const l = len(d); return [a[0] + Math.cos(ang) * l, a[1] + Math.sin(ang) * l]; }
export function toolUp(e, p, scale) {
  if (toolHooks[app.tool]) return toolHooks[app.tool].up(e, p, scale);
  if (app.tool === 'pencil' && pixelHooks.on()) return pixelHooks.up(e, p);
  if (!D) return false; const L = activeLayer();
  if (app.tool === 'pencil') { const raw = D.pts; if (raw.length > 2 && L) { const tol = 8 / scale; const ends = openEnds(L, raw[0], tol);
      if (ends) { extendPath(L, ends, raw, scale, tol); } /* HS3-024: Strich am Ende eines offenen Pfads verlängert diesen Pfad */
      else { const closed = len(sub(raw[0], raw[raw.length - 1])) < 12 / scale; L.paths.push(pencilPath(raw, closed, scale)); } } commit(); return true; }
  if (app.tool === 'shape') { if ((D.maxPx || 0) <= 3 && L) { /* HS3-032: kleines Zittern (≤ 3 px) gilt als Klick → Dialog */ L.paths.splice(D.ci, 1); const at = D.a; D = null; changed('layer'); shapeDialog(at); return true; } const ci = D.ci; app.sel = new Set((L.paths[ci] ? L.paths[ci].pts : []).map((_, i) => 'n:' + ci + ':' + i)); /* wie Glyphs: die neue Form ist ausgewählt */ commit(); return true; }
  if (D.kind === 'origin') { if (!D.moved) { origin = { p: snapP(p), sig: selSig() }; changed('view'); } D = null; return true; }
  if (app.tool === 'rotate' || app.tool === 'scale') { if (!D.moved) { origin = { p: snapP(p), sig: selSig() }; { const u = evApi.uiState && evApi.uiState(); if (u) u.refPoint = origin.p.slice(); } /* Handbuch: Klick mit Drehen/Skalieren setzt auch den Bezugspunkt der Transformations-Palette (Fadenkreuz) */ D = null; changed('view'); return true; } commit(); return true; }
  if (D.kind === 'knife') { const a = D.a, b = D.b; D = null; if (len(sub(a, b)) < 1) return true; const name = activeGlyphName(); const before = snapshotLayer(name, app.master); const n = knife(L, a, b); if (n) { app.sel.clear(); recordLayer('Knife', name, app.master, before); } else toast('The cut line has to cross a path twice.', 'info', 2000); changed('layer'); return true; }
  if (D.kind === 'measure') { D.keep = true; return true; }
  return false;
}
// ---------- overlay ----------
export function drawToolOverlay(ctx, T, scale) {
  if (toolHooks[app.tool] && toolHooks[app.tool].draw) return toolHooks[app.tool].draw(ctx, T, scale);
  if (app.tool === 'measure') drawAllCoords(ctx, T, scale);
  if ((app.tool === 'rotate' || app.tool === 'scale') && !D) { const o = originNow(); if (o) { const c = T(o); ctx.save(); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(c[0], c[1], 5, 0, Math.PI * 2); ctx.moveTo(c[0] - 9, c[1]); ctx.lineTo(c[0] + 9, c[1]); ctx.moveTo(c[0], c[1] - 9); ctx.lineTo(c[0], c[1] + 9); ctx.stroke(); ctx.restore(); } }
  if (!D) return; const font = '11px system-ui, "Segoe UI", sans-serif';
  if (app.tool === 'pencil' && D.pts) { ctx.beginPath(); D.pts.forEach((q, i) => { const s = T(q); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.5; ctx.stroke(); }
  if ((app.tool === 'rotate' || app.tool === 'scale') && D.c) { const c = T(D.c); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c[0] - 6, c[1]); ctx.lineTo(c[0] + 6, c[1]); ctx.moveTo(c[0], c[1] - 6); ctx.lineTo(c[0], c[1] + 6); ctx.stroke();
    const lbl = app.tool === 'rotate' ? (Math.round((D.angle || 0) * 1800 / Math.PI) / 10) + '°' : Math.round((D.sx ?? 1) * 100) + ' % × ' + Math.round((D.sy ?? 1) * 100) + ' %'; pill(ctx, lbl, c[0] + 10, c[1] - 24, font); }
  if (app.tool === 'shape' && D.ci != null) { const L = activeLayer(); const P = L && L.paths[D.ci]; if (P && P.pts.length) { // Größenschild B×H am Zeiger wie Glyphs
    const xs = P.pts.map((q) => q.a[0]), ys = P.pts.map((q) => q.a[1]); const w = Math.round(Math.max(...xs) - Math.min(...xs)), h = Math.round(Math.max(...ys) - Math.min(...ys)); const b = T(D.b); pill(ctx, w + ' × ' + h, b[0] + 12, b[1] + 8, font); } }
  if (D.kind === 'knife' || D.kind === 'measure') {
    const a = T(D.a), b = T(D.b); ctx.strokeStyle = D.kind === 'knife' ? '#e0573b' : '#1a9e75'; ctx.lineWidth = 1.2; ctx.setLineDash(D.kind === 'knife' ? [5, 3] : []); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    if (D.kind === 'measure') {
      const L = activeLayer(); let hits = []; const gray = [];
      for (const m of measureItems(true)) { const paths = m.active ? (L ? L.paths.concat(compPaths(L)) : []) : app.font.flatPaths(m.name, m.key) || []; const off = [m.dx, m.dy]; const r = measureHits(paths, sub(D.a, off), sub(D.b, off));
        for (const h of r.hits) hits.push({ u: h.u, p: add(h.p, off) }); for (const h of r.gray) gray.push({ u: h.u, p: add(h.p, off) }); }
      hits.sort((x, y) => x.u - y.u); lastMeasure.hits = hits.map((h) => h.p);
      for (const h of gray) { const s = T(h.p); ctx.beginPath(); ctx.arc(s[0], s[1], 3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(160,168,180,0.7)'; ctx.fill(); }
      const pts = [D.a, ...hits.map((h) => h.p), D.b];
      for (const h of hits) { const s = T(h.p); ctx.beginPath(); ctx.arc(s[0], s[1], 3, 0, Math.PI * 2); ctx.fillStyle = '#1a9e75'; ctx.fill(); }
      for (let i = 0; i < pts.length - 1; i++) { const m = T([(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]); const d = len(sub(pts[i + 1], pts[i])); if (d * scale > 24) pill(ctx, String(Math.round(d * 10) / 10), m[0] - 12, m[1] - 20, font); }
      const d = sub(D.b, D.a); let ang = Math.atan2(-d[0], d[1]) * 180 / Math.PI; if (ang < 0) ang += 360; /* Handbuch: gegen den Uhrzeigersinn, 0° = senkrecht nach oben */
      pill(ctx, 'Δx ' + Math.round(d[0]) + '  Δy ' + Math.round(d[1]) + '  ↔ ' + Math.round(len(d) * 10) / 10 + '  ∠ ' + (Math.round(ang * 10) / 10) + '°', b[0] + 10, b[1] + 6, font);
    }
  }
}
/* Schnittpunkte des Lineals mit den Umrissen einer Glyphe; wie Glyphs zählen Schnitte innerhalb überlappender Formen nicht (hellgrau) */
function measureHits(paths, a, b) {
  let hits = []; for (const P of paths) hits.push(...lineHits(P, a, b)); const gray = [];
  if (hits.length > 2) { const P2 = new Path2D(); for (const P of paths) { if (!P.closed || P.pts.length < 2) continue; const n = P.pts.length; P2.moveTo(...P.pts[0].a); for (let i = 1; i <= n; i++) { const A = P.pts[i - 1], B = P.pts[i % n]; P2.bezierCurveTo(...(A.r || A.a), ...(B.l || B.a), ...B.a); } P2.closePath(); }
    const cx = ovCtx || (ovCtx = document.createElement('canvas').getContext('2d')); const dl = len(sub(b, a)) || 1; const e = [(b[0] - a[0]) / dl * 0.6, (b[1] - a[1]) / dl * 0.6];
    const inside = (q) => cx.isPointInPath(P2, q[0], q[1], 'nonzero'); hits = hits.filter((h) => { const g = inside([h.p[0] - e[0], h.p[1] - e[1]]) && inside([h.p[0] + e[0], h.p[1] + e[1]]); if (g) gray.push(h); return !g; }); }
  return { hits, gray };
}
/* Komponenten der aktiven Glyphe als Pfade (das Lineal schneidet auch sie) */
function compPaths(L) { return (L.components || []).flatMap((c) => (app.font.flatPaths(c.ref, app.master) || []).map((P) => transformPath(P, compMatrix(c)))); }
/* Messwerkzeug wie Glyphs: alle Koordinaten auf einmal – blau = Kurvenpunkte, grün = Griffe,
   rot = Abstand zum nächsten Kurvenpunkt (Δx berücksichtigt den Kursivwinkel) */
const lastMeasure = { hits: [], glyphs: [] }; if (typeof window !== 'undefined') window.__ffRuler = lastMeasure;
/* Handbuch (HS3-044/045): das Messwerkzeug wirkt auf alle sichtbaren Glyphen der Zeile – Versatz jeder Glyphe zur aktiven Glyphe */
function measureItems(withActive) {
  const its = evApi.items ? evApi.items() : []; const act = its.find((x) => x.active); if (!act) return [];
  const [Wd, Hd] = evApi.size(); const out = [];
  for (const it of its) { const dx = it.x - act.x, dy = it.y - act.y;
    if (it.active) { if (withActive) out.push({ name: it.name, dx: 0, dy: 0, active: true }); continue; }
    const s0 = evApi.toScreen([0, 0], it); if (s0[0] > Wd + 50 || s0[1] < -Hd || s0[1] > 2 * Hd) continue; const L2 = app.font.layer(it.name, it.key) || app.font.layer(it.name, app.master); const w = (L2 && L2.width) || 600; const s1 = evApi.toScreen([w, 0], it); if (s1[0] < -50) continue;
    out.push({ name: it.name, dx, dy, key: it.key, layer: L2 }); }
  return out;
}
function drawAllCoords(ctx, T, scale) {
  const L0 = activeLayer(); if (!L0) return; lastMeasure.glyphs = measureItems(true).map((m) => m.name);
  for (const m of measureItems(true)) { if (m.active) { coordsOf(ctx, T, scale, L0); continue; } const flat = app.font.flatPaths(m.name, m.key) || []; const T2 = (q) => T([q[0] + m.dx, q[1] + m.dy]); coordsOf(ctx, T2, scale, { paths: flat, anchors: (m.layer && m.layer.anchors) || [] }); }
}
function coordsOf(ctx, T, scale, L) {
  const f = (x) => String(Math.round(x * 10) / 10);
  const tn = Math.tan((italicAngle() || 0) * Math.PI / 180);
  ctx.font = '10px system-ui, "Segoe UI", sans-serif'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
  const lab = (txt, x, y, col) => { const w = ctx.measureText(txt).width + 4; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x - 2, y - 1, w, 12); ctx.fillStyle = col; ctx.fillText(txt, x, y); };
  for (const P of L.paths || []) {
    const n = P.pts.length;
    for (let i = 0; i < n; i++) { const q = P.pts[i]; const A = T(q.a); lab(f(q.a[0]) + ', ' + f(q.a[1]), A[0] + 6, A[1] + 5, '#1f5fd0');
      for (const h of [q.l, q.r]) if (h && (h[0] !== q.a[0] || h[1] !== q.a[1])) { const H = T(h); lab(f(h[0]) + ', ' + f(h[1]), H[0] + 5, H[1] + 4, '#16865f'); }
      if (!P.closed && i === n - 1) continue; const q2 = P.pts[(i + 1) % n]; if (q2 === q) continue;
      const dy = q2.a[1] - q.a[1], dx = q2.a[0] - q.a[0] - dy * tn; const M = T([(q.a[0] + q2.a[0]) / 2, (q.a[1] + q2.a[1]) / 2]);
      if (len(sub(q2.a, q.a)) * scale > 30) lab(f(dx) + ', ' + f(dy), M[0] + 4, M[1] - 14, '#d2412a'); }
  }
  for (const an of L.anchors || []) { const A = T([an.x, an.y]); lab(f(an.x) + ', ' + f(an.y), A[0] + 7, A[1] + 4, '#1f5fd0'); }
}
/* G beim Ziehen des Lineals legt eine Messhilfslinie an (wie Glyphs) */
if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => {
  if (app.tool !== 'measure' || !D || D.kind !== 'measure' || ((e.ctrlKey || e.altKey) && !tempPrev) || e.key.toLowerCase() !== 'g') return;
  e.preventDefault(); e.stopPropagation(); const L = activeLayer(); if (!L || len(sub(D.b, D.a)) < 1) return;
  const name = activeGlyphName(); const before = snapshotLayer(name, app.master); const d = sub(D.b, D.a);
  (L.guides = L.guides || []).push({ x: Math.round(D.a[0] * 100) / 100, y: Math.round(D.a[1] * 100) / 100, angle: Math.round(Math.atan2(d[1], d[0]) * 18000 / Math.PI) / 100, measure: true });
  recordLayer('Add Guide', name, app.master, before); changed('layer'); toast('Measurement guide added.', 'ok', 1500);
}, true);
function pill(ctx, txt, x, y, font) { ctx.font = font; const w = ctx.measureText(txt).width + 10; ctx.fillStyle = '#dde8fa'; ctx.fillRect(x, y, w, 18); ctx.fillStyle = '#1f4fae'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + 5, y + 9); }
let ovCtx = null;
export function toolReset() { D = null; }
export { knife, pencilPath, shapePath };
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { if (e.key !== ' ' || !D || app.tool !== 'shape' || D.ci == null) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && !D.space) D.space = { p: D.last || D.b, a: D.a.slice(), b: D.b.slice() }; }, true);
  window.addEventListener('keyup', (e) => { if (e.key !== ' ' || !D || app.tool !== 'shape' || !D.space) return; e.stopImmediatePropagation(); D.space = null; }, true);
}

/* Handbuch: Strg+Alt (⌘⌥⌃) halten schaltet aus jedem Werkzeug vorübergehend auf Messen (Lineal + Koordinaten); Loslassen kehrt zurück */
let tempPrev = null; export const tempMeasureFrom = () => tempPrev;
function tempOff() { if (tempPrev == null) return; if (app.tool === 'measure') app.tool = tempPrev; tempPrev = null; if (D && D.kind === 'measure') D = null; changed('view'); }
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey && e.altKey) || (e.key !== 'Control' && e.key !== 'Alt') || e.shiftKey || tempPrev != null) return; const t = curTab(); if (!t || t.type !== 'edit') return;
    if (app.tool === 'measure' || app.tool === 'text') return; const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
    tempPrev = app.tool; app.tool = 'measure'; changed('view');
  }, true);
  window.addEventListener('keyup', (e) => { if (tempPrev != null && (!e.ctrlKey || !e.altKey)) tempOff(); }, true);
  window.addEventListener('keydown', (e) => { if (tempPrev != null && e.key !== 'Control' && e.key !== 'Alt' && e.key.toLowerCase() !== 'g') tempOff(); }, true); /* andere Taste (z. B. Strg+Alt+Pfeil): Kürzel normal */
  window.addEventListener('blur', tempOff);
  /* Strg+Alt-Ziehen an einem Punkt/Griff bleibt beim Werkzeug (Nudge u. a.); nur auf freier Fläche misst das Lineal */
  window.addEventListener('pointerdown', (e) => { if (tempPrev == null || e.button !== 0 || e.target !== evApi.canvas()) return; let h = null; try { h = evApi.hitAt(e); } catch (x) { h = null; } if (h) { app.tool = tempPrev; tempPrev = null; } }, true);
}
