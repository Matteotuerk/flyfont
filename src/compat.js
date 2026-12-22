// Ductus – View › Show Master Compatibility: alle Master übereinander, Verbindungslinien zwischen gleichen Punkten,
// Griffe mit stark abweichender Richtung markiert, Liste der Probleme mit „Fix“ (Reihenfolge, Startpunkt, Richtung).
import { app, changed, curTab, activeGlyphName, activeKey, layerStruct, recordLayers, toast, cmd, activeLayer, snapshotLayer, recordLayer } from './app.js';
import { screenOf } from './editview.js';
import { clone, pathsBounds } from './model.js';
import { signedArea } from './geom.js';
import * as GW from '../engine/fontbuilder.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ang = (v) => Math.atan2(v[1], v[0]);
const hdir = (q, s) => [q[s][0] - q.a[0], q[s][1] - q.a[1]];
const hasH = (q, s) => Math.hypot(...hdir(q, s)) > 0.01;
function angDiff(a, b) { let d = Math.abs(a - b) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return d * 180 / Math.PI; }

// ---- Zeichnen (wird von der Bearbeitungsansicht für jeden anderen Master aufgerufen) ----
// Linien von jedem Punkt der aktiven Ebene zum gleichen Punkt im Master LM; Griffe mit > 20° Abweichung gelb
export function drawCompatLines(ctx, L, LM, T, color) {
  ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.globalAlpha = 0.55; ctx.setLineDash([2, 3]); ctx.beginPath();
  L.paths.forEach((P, ci) => { const PM = LM.paths[ci]; if (!PM || PM.pts.length !== P.pts.length) return;
    P.pts.forEach((q, i) => { const m = PM.pts[i]; const a = T(q.a), b = T(m.a); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }); });
  ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  // Griff-Richtungen vergleichen (wie Glyphs: Winkel über 20° gelb)
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(232,180,30,0.9)'; ctx.beginPath();
  L.paths.forEach((P, ci) => { const PM = LM.paths[ci]; if (!PM || PM.pts.length !== P.pts.length) return;
    P.pts.forEach((q, i) => { const m = PM.pts[i]; for (const s of ['l', 'r']) { if (!hasH(q, s) || !hasH(m, s)) continue; if (angDiff(ang(hdir(q, s)), ang(hdir(m, s))) > 20) { for (const X of [q, m]) { const a = T(X.a), b = T(X[s]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } } } }); });
  ctx.stroke();
  // Pfade mit anderer Punktzahl rot
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(214,60,60,0.85)';
  L.paths.forEach((P, ci) => { const PM = LM.paths[ci]; if (PM && PM.pts.length === P.pts.length) return; if (!PM) return; ctx.beginPath(); trace(ctx, PM, T); ctx.stroke(); });
  // Segmente wie im Handbuch: grün = passt, gelb = Griff-Richtung > 20°, rot = Gerade hier, Kurve dort
  L.paths.forEach((P, ci) => { const PM = LM.paths[ci]; if (!PM || PM.pts.length !== P.pts.length) return; const n = P.pts.length;
    for (let i = 0; i < (P.closed ? n : n - 1); i++) { const a = P.pts[i], b = P.pts[(i + 1) % n], A = PM.pts[i], B = PM.pts[(i + 1) % n];
      const curve = hasH(a, 'r') || hasH(b, 'l'), curveM = hasH(A, 'r') || hasH(B, 'l');
      const bad = curve !== curveM, warn = !bad && curve && ((hasH(a, 'r') && hasH(A, 'r') && angDiff(ang(hdir(a, 'r')), ang(hdir(A, 'r'))) > 20) || (hasH(b, 'l') && hasH(B, 'l') && angDiff(ang(hdir(b, 'l')), ang(hdir(B, 'l'))) > 20));
      ctx.strokeStyle = bad ? 'rgba(214,60,60,0.9)' : warn ? 'rgba(232,180,30,0.9)' : 'rgba(70,160,70,0.55)'; ctx.lineWidth = bad || warn ? 5 : 2.4;
      ctx.beginPath(); const p0 = T(a.a), p1 = T(a.r), p2 = T(b.l), p3 = T(b.a); ctx.moveTo(p0[0], p0[1]); ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); ctx.stroke(); } });
  // Formzentren verbinden; vertauschte Formen (Shape-Shifter) rot, die Linien kreuzen sich dann sichtbar
  const ord = matchOrder(L, LM);
  ctx.setLineDash([5, 3]); ctx.lineWidth = 1.2;
  L.paths.forEach((P, ci) => { const PM = LM.paths[ci]; if (!PM || !P.pts.length || !PM.pts.length) return; const a = T(center(P)), b = T(center(PM)); const swapped = ord && ord[ci] !== ci;
    ctx.strokeStyle = swapped ? 'rgba(214,60,60,0.9)' : color; ctx.globalAlpha = swapped ? 1 : 0.5; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(a[0], a[1], 2.5, 0, Math.PI * 2); ctx.fill(); });
  // Anker: gestrichelte Linie zum gleichnamigen Anker; fehlt er dort, rote Linie zum Ursprung (0,0) und rote Beschriftung
  const o = T([0, 0]); ctx.font = '10px system-ui, sans-serif'; ctx.textBaseline = 'middle';
  for (const an of L.anchors) { const m = LM.anchors.find((x) => x.name === an.name); const a = T([an.x, an.y]);
    if (m) { const b = T([m.x, m.y]); ctx.strokeStyle = color; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.globalAlpha = 1; }
    else { ctx.strokeStyle = 'rgba(214,60,60,0.85)'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(o[0], o[1]); ctx.stroke(); ctx.fillStyle = '#c23b3b'; ctx.fillText(an.name + ' missing in other master', a[0] + 8, a[1] + 10); } }
  // Pfade, die im anderen Master fehlen: Linie vom Startpunkt zum Ursprung
  ctx.strokeStyle = 'rgba(214,60,60,0.85)';
  L.paths.forEach((P, ci) => { if (LM.paths[ci] || !P.pts.length) return; const a = T(P.pts[0].a); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(o[0], o[1]); ctx.stroke(); });
  // Komponenten: anderer Name oder fehlend → rote Beschriftung am Objekt
  L.components.forEach((c, k) => { const cm = LM.components[k]; if (cm && cm.ref === c.ref) return; const a = T([+c.x || 0, +c.y || 0]); ctx.fillStyle = '#c23b3b';
    ctx.fillText(c.ref + (cm ? ' ≠ ' + cm.ref : ' missing') + ' in other master', a[0] + 6, a[1] - 8); if (!cm) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(o[0], o[1]); ctx.stroke(); } });
  ctx.setLineDash([]);
  ctx.restore();
}
// Roter Balken über der Glyphe, wenn ihre Master nicht kompatibel sind (Handbuch: über der Oberlänge)
const barCache = new Map();
// erste Wechsel-Ebene mit demselben Bereich (Glyphs: Bracket-Ebenen einer Gruppe bilden eigene Master-Reihe)
function bracketRef(g, k) { const key = (x) => { const i = GW.bracketInfo(x); return i ? JSON.stringify(i.rules || [i.min, i.max]) : null; }; const kk = key(k); for (const x in g.layers) { const L = g.layers[x]; if (L.meta && L.meta.kind === 'bracket' && key(x) === kk) return L; } return null; }
export function incompatible(name) {
  const f = app.font; const key = f.rev + '|' + name; if (barCache.has(key)) return barCache.get(key); if (barCache.size > 4000) barCache.clear();
  const g = f.glyph(name); let bad = false;
  if (g && f.masters.length > 1) { const R = g.layers[f.masters[0]]; if (R) for (const k in g.layers) { const M = g.layers[k]; if (M === R || (M.meta && !['brace', 'bracket'].includes(M.meta.kind)) || (!M.meta && !f.masters.includes(k))) continue; const ref = M.meta && M.meta.kind === 'bracket' ? bracketRef(g, k) : R; if (!ref || ref === M) continue; /* Wechsel-Ebenen müssen nur untereinander passen (gleicher Bereich), nicht zu den Mastern */
      if (issuesOf(ref, M, k).some((x) => !['corder', 'aorder'].includes(x.kind))) { bad = true; break; } } }
  barCache.set(key, bad); return bad;
}
export function drawCompatBar(ctx, name, T) {
  if (!app.font || app.font.masters.length < 2 || !incompatible(name)) return; const L = app.font.layer(name, app.master); if (!L) return;
  const asc = +(app.font.project.masters.find((m) => m.name === app.master) || {}).ascender || +app.font.project.ascender || 800;
  const a = T([0, asc]), b = T([L.width, asc]); ctx.save(); ctx.fillStyle = 'rgba(214,60,60,0.85)'; ctx.fillRect(a[0], a[1] - 16, Math.max(4, b[0] - a[0]), 4); ctx.restore();
}
function trace(ctx, P, T) { const n = P.pts.length; if (!n) return; let a = T(P.pts[0].a); ctx.moveTo(a[0], a[1]); const m = P.closed ? n : n - 1; for (let i = 0; i < m; i++) { const p = P.pts[i], q = P.pts[(i + 1) % n]; const b = T(p.r), c = T(q.l), d = T(q.a); ctx.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]); } if (P.closed) ctx.closePath(); }

// ---- Prüfen ----
const center = (P) => { const b = pathsBounds([P]); return b ? [(b.xMin + b.xMax) / 2, (b.yMin + b.yMax) / 2] : [0, 0]; };
// Probleme eines Masters gegenüber der Bezugsebene R
export function issuesOf(R, M, mName) {
  const out = [];
  if (M.paths.length !== R.paths.length) out.push({ kind: 'paths', msg: mName + ': ' + M.paths.length + ' path(s), here ' + R.paths.length });
  const n = Math.min(M.paths.length, R.paths.length);
  const ord = matchOrder(R, M);
  if (ord && ord.some((j, i) => j !== i)) out.push({ kind: 'order', fix: true, msg: mName + ': paths are in a different order' });
  const P2 = ord && ord.every((j, i) => j === i) ? M.paths : ord ? ord.map((j) => M.paths[j]) : M.paths;
  for (let i = 0; i < n; i++) {
    const a = R.paths[i], b = P2[i]; if (!b) continue;
    if (a.pts.length !== b.pts.length) { out.push({ kind: 'count', path: i, msg: mName + ': path ' + (i + 1) + ' has ' + b.pts.length + ' points, here ' + a.pts.length }); continue; }
    if (a.closed !== b.closed) { out.push({ kind: 'open', path: i, msg: mName + ': path ' + (i + 1) + ' is ' + (b.closed ? 'closed' : 'open') }); continue; }
    if (a.closed && Math.sign(signedArea(a)) !== Math.sign(signedArea(b))) out.push({ kind: 'dir', path: i, fix: true, msg: mName + ': path ' + (i + 1) + ' runs the other way' });
    else if (a.closed && bestStart(a, b) !== 0) out.push({ kind: 'start', path: i, fix: true, msg: mName + ': path ' + (i + 1) + ' starts at another point' });
    else { const bad = a.pts.findIndex((q, k) => (hasH(q, 'r') !== hasH(b.pts[k], 'r')) || (hasH(q, 'l') !== hasH(b.pts[k], 'l'))); if (bad >= 0) out.push({ kind: 'seg', path: i, msg: mName + ': path ' + (i + 1) + ', point ' + (bad + 1) + ': line here, curve there (or the other way round)' }); }
  }
  const rc = R.components.map((c) => c.ref).join(), mc = M.components.map((c) => c.ref).join();
  if (rc !== mc) { const same = R.components.map((c) => c.ref).sort().join() === M.components.map((c) => c.ref).sort().join(); out.push({ kind: same ? 'corder' : 'comps', fix: same, msg: mName + (same ? ': components are in a different order' : ': other components (' + (mc || 'none') + ')') }); }
  const ra = R.anchors.map((a) => a.name).join(), ma = M.anchors.map((a) => a.name).join();
  if (ra !== ma) { const same = R.anchors.map((a) => a.name).sort().join() === M.anchors.map((a) => a.name).sort().join(); out.push({ kind: same ? 'aorder' : 'anchors', fix: same, msg: mName + (same ? ': anchors are in a different order' : ': other anchors (' + (ma || 'none') + ')') }); }
  return out;
}
// Reihenfolge der Pfade von M passend zu R (nach Lage, Größe und Punktzahl), null wenn Anzahl verschieden
function matchOrder(R, M) {
  if (R.paths.length !== M.paths.length || !R.paths.length) return null;
  const bR = pathsBounds(R.paths), bM = pathsBounds(M.paths); if (!bR || !bM) return null;
  const nrm = (b, p) => [(p[0] - b.xMin) / ((b.xMax - b.xMin) || 1), (p[1] - b.yMin) / ((b.yMax - b.yMin) || 1)];
  // Mitte und Größe (relativ zum ganzen Umriss), damit auch ineinander liegende Formen (o, Punzen) richtig zugeordnet werden
  const feat = (b, P) => { const c = nrm(b, center(P)); const q = pathsBounds([P]); return [c[0], c[1], (q.xMax - q.xMin) / ((b.xMax - b.xMin) || 1), (q.yMax - q.yMin) / ((b.yMax - b.yMin) || 1)]; };
  const cR = R.paths.map((P) => feat(bR, P)), cM = M.paths.map((P) => feat(bM, P));
  const used = new Set(); const ord = [];
  // gierig: zuerst gleiche Punktzahl, dann nächste Mitte
  for (let i = 0; i < R.paths.length; i++) {
    let best = -1, d0 = Infinity;
    for (let j = 0; j < M.paths.length; j++) { if (used.has(j)) continue; const d = Math.hypot(cR[i][0] - cM[j][0], cR[i][1] - cM[j][1], cR[i][2] - cM[j][2], cR[i][3] - cM[j][3]) + (M.paths[j].pts.length === R.paths[i].pts.length ? 0 : 10); if (d < d0) { d0 = d; best = j; } }
    used.add(best); ord.push(best);
  }
  return ord;
}
// Startpunkt von b, der am besten zu a passt (Verschiebung der Punktliste)
function bestStart(a, b) {
  const n = a.pts.length; if (n !== b.pts.length || n < 2) return 0;
  const ba = pathsBounds([a]), bb = pathsBounds([b]); const nrm = (B, p) => [(p[0] - B.xMin) / ((B.xMax - B.xMin) || 1), (p[1] - B.yMin) / ((B.yMax - B.yMin) || 1)];
  let best = 0, d0 = Infinity;
  for (let s = 0; s < n; s++) {
    let d = 0; for (let k = 0; k < n; k++) { const p = nrm(ba, a.pts[k].a), q = nrm(bb, b.pts[(k + s) % n].a); d += Math.hypot(p[0] - q[0], p[1] - q[1]); if (hasH(a.pts[k], 'r') !== hasH(b.pts[(k + s) % n], 'r')) d += 0.5; }
    if (d < d0 - 1e-9) { d0 = d; best = s; }
  }
  return best;
}
const rev = (P) => { const pts = P.pts.slice().reverse().map((q) => ({ a: q.a, l: q.r, r: q.l, smooth: q.smooth })); if (P.closed) pts.unshift(pts.pop()); return { ...P, pts }; };
// Automatisch reparierbar: Reihenfolge der Pfade/Komponenten/Anker, Richtung, Startpunkt – an der Bezugsebene ausgerichtet
export function repairLayer(R, M) {
  const X = clone(M);
  const ord = matchOrder(R, X); if (ord && new Set(ord).size === ord.length) X.paths = ord.map((j) => X.paths[j]);
  X.paths = X.paths.map((b, i) => { const a = R.paths[i]; if (!a || !a.closed || !b.closed || a.pts.length !== b.pts.length) return b;
    if (Math.sign(signedArea(a)) !== Math.sign(signedArea(b))) b = rev(b);
    const s = bestStart(a, b); return s ? { ...b, pts: b.pts.slice(s).concat(b.pts.slice(0, s)) } : b; });
  const rc = R.components.map((c) => c.ref); if (rc.slice().sort().join() === X.components.map((c) => c.ref).sort().join()) { const pool = X.components.slice(); X.components = rc.map((r) => pool.splice(pool.findIndex((c) => c.ref === r), 1)[0]); }
  const ra = R.anchors.map((a) => a.name); if (ra.slice().sort().join() === X.anchors.map((a) => a.name).sort().join()) X.anchors = ra.map((n) => X.anchors.find((a) => a.name === n));
  return X;
}
export function glyphIssues(name) {
  const g = app.font.glyph(name); if (!g) return []; const R = g.layers[activeKey()] || g.layers[app.master]; const out = [];
  for (const m of app.font.masters) { if (!g.layers[m] || g.layers[m] === R) continue; out.push(...issuesOf(R, g.layers[m], app.font.masterLabel(m)).map((x) => ({ ...x, master: m }))); }
  for (const k in g.layers) { const L = g.layers[k]; if (!L.meta || L.meta.kind !== 'brace' || L === R) continue; out.push(...issuesOf(R, L, k).map((x) => ({ ...x, master: k }))); }
  return out;
}
export function fixCompatibility(name) {
  name = name || activeGlyphName(); const g = app.font.glyph(name); if (!g) return 0;
  const R = g.layers[activeKey()] || g.layers[app.master]; const map = {}; let n = 0;
  const keys = app.font.masters.concat(Object.keys(g.layers).filter((k) => g.layers[k].meta && g.layers[k].meta.kind === 'brace'));
  for (const k of keys) { const M = g.layers[k]; if (!M || M === R) continue; const X = repairLayer(R, M); if (JSON.stringify(X) !== JSON.stringify(M)) { map[k] = { before: clone(M), after: clone(X) }; g.layers[k] = X; n++; } }
  if (n) recordLayers('Fix Compatibility', name, map);
  return n;
}

// ---- Liste neben der Zeichenfläche ----
let box = null;
export function updateCompatPanel() {
  const wrap = document.getElementById('editWrap'); if (!wrap) return;
  if (!box) { box = document.createElement('div'); box.id = 'compatBox'; box.className = 'compatBox'; wrap.appendChild(box);
    box.addEventListener('click', (e) => { if (e.target.closest('[data-cfix]')) { const n = fixCompatibility(); toast(n ? 'Repaired ' + n + ' layer(s): order, start points and directions now match “' + activeKey() + '”. Ctrl+Z undoes it.' : 'Nothing to repair automatically.', n ? 'ok' : 'info', 4500); changed('layer'); } }); }
  const t = curTab(); const name = activeGlyphName();
  if (!app.settings.showMasters || !t || t.type !== 'edit' || !name || app.font.masters.length < 2) { box.hidden = true; return; }
  const iss = glyphIssues(name); const fixable = iss.some((x) => x.fix);
  box.hidden = false;
  box.innerHTML = '<div class="cbH">' + (iss.length ? '<span class="cbBad">!</span> ' + iss.length + ' compatibility problem' + (iss.length > 1 ? 's' : '') : '<span class="cbOk">✓</span> All masters compatible') + '</div>' +
    (iss.length ? '<ul>' + iss.slice(0, 8).map((x) => '<li class="' + (x.fix ? 'fixable' : '') + '">' + esc(x.msg) + '</li>').join('') + (iss.length > 8 ? '<li>… ' + (iss.length - 8) + ' more</li>' : '') + '</ul>' : '<p>Dotted lines connect the same point in every master. Yellow handles turn by more than 20°.</p>') +
    (fixable ? '<button class="pbtn" data-cfix title="Match path order, start points, directions, component and anchor order to the active layer">Fix automatically</button>' : '');
}
export function registerCompatCommands() {
  setTimeout(initShapeDrag, 0);
  cmd('fixCompat', '', 'Fix Master Compatibility', '', () => { const n = fixCompatibility(); toast(n ? 'Repaired ' + n + ' layer(s).' : 'Nothing to repair automatically.', n ? 'ok' : 'info'); changed('layer'); }, { enabled: () => !!activeGlyphName(), syn: 'compatibility repair start point order direction shape order masters' });
}

// Handbuch E34: in „Master übereinander“ den Verbindungspunkt (Formzentrum) einer Form auf eine andere ziehen = Formen tauschen
let shapeDrag = null;
const centersOnScreen = (L) => L.paths.map((P) => (P.pts.length ? screenOf(center(P)) : null));
export function drawShapeDrag(ctx, L, T) { /* L = aktive Ebene; beim Ziehen in einem anderen Master dessen Ebene */
  if (!shapeDrag || !L || shapeDrag.name !== activeGlyphName()) return; { const g = app.font.glyph(shapeDrag.name); if (g && g.layers[shapeDrag.master]) L = g.layers[shapeDrag.master]; } const P = L.paths[shapeDrag.ci]; if (!P) return;
  const a = T(center(P)); const r = ctx.canvas.getBoundingClientRect(); const b = [shapeDrag.cur[0] - r.left, shapeDrag.cur[1] - r.top];
  ctx.save(); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#2f6fdf'; ctx.beginPath(); ctx.arc(b[0], b[1], 4, 0, Math.PI * 2); ctx.fill();
  if (shapeDrag.target != null && L.paths[shapeDrag.target]) { const t = T(center(L.paths[shapeDrag.target])); ctx.beginPath(); ctx.arc(t[0], t[1], 7, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}
export function swapShapes(name, master, i, j) {
  const L = app.font.glyph(name) && app.font.glyph(name).layers[master]; if (!L || i === j || !L.paths[i] || !L.paths[j]) return false;
  const before = snapshotLayer(name, master); const t = L.paths[i]; L.paths[i] = L.paths[j]; L.paths[j] = t;
  app.font.touch && app.font.touch(); recordLayer('Change Shape Order', name, master, before); changed('layer'); return true;
}
export function initShapeDrag() {
  const cv = document.getElementById('editCanvas'); if (!cv) return;
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || app.tool !== 'select' || !app.settings.showMasters || app.bgEdit) return; const L0 = activeLayer(); if (!L0) return;
    /* Handbuch: auch die Enden der Verbindungslinien in den anderen Mastern lassen sich auf die richtige Form ziehen */
    const g = app.font.glyph(activeGlyphName()); const order = [app.master].concat(app.font.masters.filter((m) => m !== app.master));
    for (const M of order) { const L = M === app.master ? L0 : g && g.layers[M]; if (!L || L.paths.length < 2) continue;
      const cs = centersOnScreen(L); const ci = cs.findIndex((s) => s && Math.hypot(s[0] - e.clientX, s[1] - e.clientY) <= 6); if (ci < 0) continue;
      e.preventDefault(); e.stopImmediatePropagation(); shapeDrag = { ci, master: M, name: activeGlyphName(), cur: [e.clientX, e.clientY], target: null }; changed('sel'); return; }
  }, true);
  window.addEventListener('pointermove', (e) => { if (!shapeDrag) return; shapeDrag.cur = [e.clientX, e.clientY]; const g = app.font.glyph(shapeDrag.name); const L = g && g.layers[shapeDrag.master]; const cs = L ? centersOnScreen(L) : [];
    const t = cs.findIndex((s, k) => s && k !== shapeDrag.ci && Math.hypot(s[0] - e.clientX, s[1] - e.clientY) <= 12); shapeDrag.target = t >= 0 ? t : null; changed('sel'); }, true);
  window.addEventListener('pointerup', () => { if (!shapeDrag) return; const d = shapeDrag; shapeDrag = null;
    if (d.target != null && swapShapes(d.name, d.master, d.ci, d.target)) toast('Shapes ' + (d.ci + 1) + ' and ' + (d.target + 1) + ' swapped in “' + (app.font.masterLabel ? app.font.masterLabel(d.master) : d.master) + '”.', 'ok', 2500); else changed('sel'); }, true);
  window.__ffShape = { swapShapes, centersOnScreen: () => { const L = activeLayer(); return L ? centersOnScreen(L) : []; } };
}
