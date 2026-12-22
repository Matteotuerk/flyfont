// Ductus – Pfadfehler im Bild markieren (View › Show Path Errors), Edit › Select Glyphs with Outline Errors,
// View › Show Curvature (Krümmungskamm an allen Kurven).
import { drawVisibleLayers } from './layers.js';
import { app, changed, toast, cmd, cmdById, curTab, saveSettings } from './app.js';
import { refresh as refreshFontView } from './fontview.js';
import { drawAngled } from './angledhandles.js';
import { drawSmartHandles } from './smarthandles.js';
import { drawCompSnap } from './compview.js';
import { drawShapeDrag } from './compat.js';

const EPS = 0.01;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const same = (a, b) => Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;
const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };
const segs = (P) => { const n = P.pts.length, out = []; for (let i = 0; i < n; i++) { if (!P.closed && i === n - 1) break; const a = P.pts[i], b = P.pts[(i + 1) % n]; out.push({ i, j: (i + 1) % n, p0: a.a, p1: a.r, p2: b.l, p3: b.a, curve: !same(a.r, a.a) || !same(b.l, b.a) }); } return out; };
// Nullstellen der Ableitung einer Bézier-Koordinate in (0,1)
function extremaT(a, b, c, d) {
  const A = -a + 3 * b - 3 * c + d, B = 2 * (a - 2 * b + c), C = b - a; const out = [];
  if (Math.abs(A) < 1e-9) { if (Math.abs(B) > 1e-9) out.push(-C / B); }
  else { const D = B * B - 4 * A * C; if (D >= 0) { const s = Math.sqrt(D); out.push((-B + s) / (2 * A), (-B - s) / (2 * A)); } }
  return out.filter((t) => t > 0.02 && t < 0.98);
}
const area = (P) => { let s = 0; const q = P.pts; for (let i = 0; i < q.length; i++) { const u = q[i].a, v = q[(i + 1) % q.length].a; s += u[0] * v[1] - v[0] * u[1]; } return s / 2; };
const inside = (pt, P) => { let c = false; const q = samples(P).map((a) => ({ a })); for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i].a, b = q[j].a; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1] || 1e-12) + a[0]) c = !c; } return c; };
const samples = (P) => { const out = []; for (const s of segs(P)) for (const t of [0, 0.25, 0.5, 0.75]) out.push(bez(s.p0, s.p1, s.p2, s.p3, t)); return out; };
// Winkel nahe an waagrecht/senkrecht, aber nicht genau (0.05° … 2°)
function almostAxis(v) { const l = Math.hypot(v[0], v[1]); if (l < 2) return ''; const ang = Math.abs(Math.atan2(v[1], v[0]) * 180 / Math.PI) % 90; const off = Math.min(ang, 90 - ang); if (off <= 0.05 || off > 2) return ''; return ang < 45 ? 'Almost horizontal' : 'Almost vertical'; }

// Alle Fehler einer Ebene: { kind, text, at:[x,y], path, i }
export function pathErrors(L) {
  const out = []; if (!L) return out; const paths = L.paths || [];
  paths.forEach((P, pi) => {
    if (!P.pts.length) return;
    if (!P.closed && P.pts.length > 1) { out.push({ kind: 'open', text: 'Open path', at: P.pts[0].a, path: pi, i: 0 }); out.push({ kind: 'open', text: 'Open path', at: P.pts[P.pts.length - 1].a, path: pi, i: P.pts.length - 1 }); }
    for (const s of segs(P)) {
      if (same(s.p0, s.p3) && !s.curve) { out.push({ kind: 'dup', text: 'Duplicate point', at: s.p0, path: pi, i: s.j }); continue; }
      if (s.curve) {
        for (const t of extremaT(s.p0[0], s.p1[0], s.p2[0], s.p3[0])) out.push({ kind: 'extreme', text: 'Missing extreme', at: bez(s.p0, s.p1, s.p2, s.p3, t), path: pi, i: s.i });
        for (const t of extremaT(s.p0[1], s.p1[1], s.p2[1], s.p3[1])) out.push({ kind: 'extreme', text: 'Missing extreme', at: bez(s.p0, s.p1, s.p2, s.p3, t), path: pi, i: s.i });
        for (const [h, base] of [[s.p1, s.p0], [s.p2, s.p3]]) { if (same(h, base)) continue; const w = almostAxis(sub(h, base)); if (w) out.push({ kind: 'axis', text: w + ' handle', at: h, path: pi, i: s.i }); }
      } else { const w = almostAxis(sub(s.p3, s.p0)); if (w) out.push({ kind: 'axis', text: w + ' line', at: [(s.p0[0] + s.p3[0]) / 2, (s.p0[1] + s.p3[1]) / 2], path: pi, i: s.i }); }
    }
  });
  // Richtung: äußere Formen gegen den Uhrzeigersinn, Punzen im Uhrzeigersinn (wie Glyphs)
  const closed = paths.map((P, i) => [P, i]).filter(([P]) => P.closed && P.pts.length > 2);
  for (const [P, pi] of closed) {
    const depth = closed.filter(([Q, qi]) => qi !== pi && Math.abs(area(Q)) > Math.abs(area(P)) && samples(P).every((q) => inside(q, Q))).length; // nur ganz innen liegende Formen zählen (Überlappungen nicht)
    const ccw = area(P) > 0; if (ccw !== (depth % 2 === 0)) out.push({ kind: 'dir', text: 'Wrong path direction', at: P.pts[0].a, path: pi, i: 0 });
  }
  return out;
}
export function glyphHasErrors(name, masters) { const g = app.font.glyph(name); if (!g) return false; return masters.some((m) => g.layers[m] && pathErrors(g.layers[m]).length > 0); }

const isEdit = () => { const t = curTab(); return t && t.type !== 'font'; };
// Zeichnen im aktiven Glyph: rote Markierungen mit kurzer Erklärung, Krümmungskamm
export function drawPathExtras(ctx, L, T) {
  if (app.settings.showCurvature) drawCurvature(ctx, L, T);
  drawVisibleLayers(ctx, L, T); drawAngled(ctx, L, T); drawSmartHandles(ctx, L, T); drawCompSnap(ctx, T); drawShapeDrag(ctx, L, T);
  { /* Handbuch: doppelte Punkte (zwei aufeinanderfolgende Punkte an derselben Stelle) bekommen immer einen roten Kreis */
    ctx.save(); ctx.strokeStyle = '#e0352b'; ctx.lineWidth = 1.5;
    for (const P of L.paths || []) { const n = P.pts.length; for (let i = 0; i < n; i++) { if (!P.closed && i === n - 1) break; const a = P.pts[i].a, b = P.pts[(i + 1) % n].a; if (n > 1 && Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01) { const S = T(a); ctx.beginPath(); ctx.arc(S[0], S[1], 9, 0, Math.PI * 2); ctx.stroke(); } } }
    ctx.restore(); }
  if (!app.settings.showPathErrors) return;
  const errs = pathErrors(L); if (!errs.length) return;
  ctx.save(); ctx.font = '10px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const seen = new Set();
  for (const e of errs) {
    const p = T(e.at); const key = Math.round(p[0] / 6) + ':' + Math.round(p[1] / 6) + e.kind; if (seen.has(key)) continue; seen.add(key);
    ctx.fillStyle = 'rgba(214,60,60,0.92)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    // kleiner Pfeil von links oben auf die Stelle
    ctx.beginPath(); ctx.moveTo(p[0] - 3, p[1] - 3); ctx.lineTo(p[0] - 14, p[1] - 9); ctx.lineTo(p[0] - 9, p[1] - 14); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(p[0] - 4, p[1] - 4); ctx.lineTo(p[0] - 16, p[1] - 16); ctx.strokeStyle = 'rgba(214,60,60,0.92)'; ctx.lineWidth = 1.6; ctx.stroke();
    const w = ctx.measureText(e.text).width + 8; ctx.fillStyle = 'rgba(253,236,236,0.95)'; ctx.fillRect(p[0] - 18 - w, p[1] - 24, w, 14);
    ctx.fillStyle = '#b23030'; ctx.fillText(e.text, p[0] - 14 - w, p[1] - 17);
  }
  ctx.restore();
}
function drawCurvature(ctx, L, T) {
  const upm = +app.font.project.upm || 1000; const gain = (app.settings.curvGain ?? 1) * upm * upm * 0.006; const lim = upm * 0.25;
  ctx.save();
  for (const P of L.paths || []) for (const s of segs(P)) {
    if (!s.curve) continue; const N = 28; const base = [], tips = [];
    for (let k = 0; k <= N; k++) {
      const t = k / N, u = 1 - t;
      const d1 = [3 * (u * u * (s.p1[0] - s.p0[0]) + 2 * u * t * (s.p2[0] - s.p1[0]) + t * t * (s.p3[0] - s.p2[0])), 3 * (u * u * (s.p1[1] - s.p0[1]) + 2 * u * t * (s.p2[1] - s.p1[1]) + t * t * (s.p3[1] - s.p2[1]))];
      const d2 = [6 * (u * (s.p2[0] - 2 * s.p1[0] + s.p0[0]) + t * (s.p3[0] - 2 * s.p2[0] + s.p1[0])), 6 * (u * (s.p2[1] - 2 * s.p1[1] + s.p0[1]) + t * (s.p3[1] - 2 * s.p2[1] + s.p1[1]))];
      const sp = Math.hypot(d1[0], d1[1]); if (sp < 1e-6) continue; const kap = (d1[0] * d2[1] - d1[1] * d2[0]) / (sp * sp * sp);
      const len = Math.max(-lim, Math.min(lim, kap * gain)); const nrm = [d1[1] / sp, -d1[0] / sp]; // nach außen (rechts der Laufrichtung)
      const p = bez(s.p0, s.p1, s.p2, s.p3, t); base.push(p); tips.push([p[0] + nrm[0] * len, p[1] + nrm[1] * len]);
    }
    if (base.length < 2) continue;
    ctx.beginPath(); let q = T(base[0]); ctx.moveTo(q[0], q[1]); for (const t of tips) { q = T(t); ctx.lineTo(q[0], q[1]); } for (let k = base.length - 1; k >= 0; k--) { q = T(base[k]); ctx.lineTo(q[0], q[1]); } ctx.closePath();
    ctx.fillStyle = 'rgba(47,111,223,0.12)'; ctx.fill();
    ctx.beginPath(); for (let k = 0; k < base.length; k++) { const a = T(base[k]), b = T(tips[k]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } ctx.strokeStyle = 'rgba(47,111,223,0.35)'; ctx.lineWidth = 0.7; ctx.stroke();
    ctx.beginPath(); q = T(tips[0]); ctx.moveTo(q[0], q[1]); for (const t of tips) { q = T(t); ctx.lineTo(q[0], q[1]); } ctx.strokeStyle = 'rgba(47,111,223,0.7)'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
}

export function selectOutlineErrors() {
  const ms = app.font.masters; const hit = app.font.glyphs.filter((g) => glyphHasErrors(g.name, ms)).map((g) => g.name);
  const i = app.tabs.findIndex((t) => t.type === 'font'); const b = document.querySelector('#tabs [data-tab="' + i + '"]'); if (b && app.tab !== i) b.click();
  app.fontSel = new Set(hit); app.settings.category = 'all'; refreshFontView();
  toast(hit.length ? hit.length + ' glyph(s) with outline errors selected (open paths, missing extremes, wrong direction, almost straight lines or handles, duplicate points). View › Show Path Errors marks them in the glyph.' : 'No outline errors found.', hit.length ? 'warn' : 'ok', 6000);
  return hit;
}

export function initPathErrors() {
  window.__ffPE = pathErrors; // für Tests
  const tog = (id, key, label) => { const run = () => { app.settings[key] = !app.settings[key]; saveSettings(); changed('view'); }; const c = cmdById.get(id);
    if (c) { c.run = run; c.enabled = () => true; c.checked = () => !!app.settings[key]; delete c.todo; delete c.disabledMsg; } else cmd(id, 'View', label, '', run, { checked: () => !!app.settings[key] }); };
  tog('showSpeedPunk', 'showCurvature', 'Show Curvature');
  tog('showPathErrors', 'showPathErrors', 'Show Path Errors');
  cmd('selectOutlineErrors', 'Edit', 'Select Glyphs with Outline Errors', '', selectOutlineErrors, { syn: 'path errors red arrows extremes direction open check' });
}
