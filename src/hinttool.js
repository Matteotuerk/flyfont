// Ductus – Hint-Werkzeug (Umschalt+H): PostScript-Hints von Hand setzen
// Ziehen von einem Punkt zu einem zweiten Punkt = Stamm-Hint (überwiegend senkrecht gezogen → horizontaler Hint, sonst vertikal).
// Klick auf einen Punkt = Ghost Hint (oben/unten nach Lage in der Form); Klick auf einen Ghost Hint oder seine Marke = oben ↔ unten.
// Alt-Klick auf einen Punkt oder eine Hint-Marke entfernt die Hints dort. Hints wirken beim OTF/CFF-Export.
import { app, activeLayer, editLayer, toast, changed } from './app.js';
import { EXTRA_TOOLS, toolHooks } from './tools.js';

let H = null;
const pt = (L, r) => L.paths[r[0]] && L.paths[r[0]].pts[r[1]];
const sameRef = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
function nearNode(L, p, tol, skip) {
  let best = null, bd = tol;
  L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (skip && skip[0] === ci && skip[1] === i) return; const d = Math.hypot(q.a[0] - p[0], q.a[1] - p[1]); if (d <= bd) { bd = d; best = [ci, i]; } }));
  return best;
}
// Treffer auf einer Hint-Marke: links neben der Glyphe (horizontal, Ghost) bzw. unter der Unterlänge (vertikal)
function hintAt(L, p, s) {
  const desc = +app.font.project.descender || -200, m = 22 / s, tol = 4 / s; const hs = L.hints || [];
  for (let k = hs.length - 1; k >= 0; k--) {
    const h = hs[k]; if (h.raw || h.tt) continue; const a = pt(L, h.o); if (!a) continue;
    if (h.ghost) { const y0 = a.a[1], y1 = y0 + (h.ghost === 'top' ? -10 : 10) / s; if (p[0] > -m && p[0] < L.width && p[1] >= Math.min(y0, y1) - tol && p[1] <= Math.max(y0, y1) + tol && (p[0] < 0 || Math.abs(p[1] - y0) < tol * 2)) return k; continue; }
    const b = pt(L, h.t); if (!b) continue;
    if (h.h) { const lo = Math.min(a.a[1], b.a[1]), hi = Math.max(a.a[1], b.a[1]); if (p[0] > -m && p[0] < 0 && p[1] >= lo - tol && p[1] <= hi + tol) return k; }
    else { const lo = Math.min(a.a[0], b.a[0]), hi = Math.max(a.a[0], b.a[0]); if (p[1] < desc && p[1] > desc - m && p[0] >= lo - tol && p[0] <= hi + tol) return k; }
  }
  return -1;
}
const horizOf = (A, B) => Math.abs(B[1] - A[1]) >= Math.abs(B[0] - A[0]);
function sideOf(L, r) { const P = L.paths[r[0]]; const ys = P.pts.map((q) => q.a[1]); return P.pts[r[1]].a[1] >= (Math.min(...ys) + Math.max(...ys)) / 2 ? 'top' : 'bottom'; }

function down(e, p, s) {
  const L = activeLayer(); if (!L) return; const tol = 8 / s;
  const n = nearNode(L, p, tol);
  if (!n) {
    const k = hintAt(L, p, s); if (k < 0) { H = null; return; }
    if (e.altKey) { editLayer('Remove Hint', (L2) => { L2.hints.splice(k, 1); if (!L2.hints.length) delete L2.hints; }); return; }
    if (L.hints[k].ghost) editLayer('Flip Ghost Hint', (L2) => { const h = L2.hints[k]; h.ghost = h.ghost === 'top' ? 'bottom' : 'top'; });
    else toast('Alt-click a hint mark to remove it. Drag from point to point for a new hint.', 'info', 2200);
    H = null; return;
  }
  if (e.altKey) {
    const at = (h) => sameRef(h.o, n) || sameRef(h.t, n); const cnt = (L.hints || []).filter((h) => !h.raw && !h.tt && at(h)).length;
    if (cnt) editLayer('Remove Hints', (L2) => { L2.hints = L2.hints.filter((h) => h.raw || h.tt || !at(h)); if (!L2.hints.length) delete L2.hints; }); else toast('No hint at this point.', 'info', 1500);
    H = null; return;
  }
  H = { a: n, start: p, p, b: null };
}
function move(e, p) {
  if (!H) return false; const L = activeLayer(); if (!L) return false;
  const s = app.tabs[app.tab].view.s; H.p = p; H.b = nearNode(L, p, 8 / s, H.a); changed('view'); return true;
}
function up(e, p, s) {
  if (!H) return false; const L = activeLayer(); const h0 = H; H = null; if (!L) return true;
  const A = pt(L, h0.a).a;
  if (h0.b) {
    const B = pt(L, h0.b).a; const horiz = horizOf(A, B); const k = horiz ? 1 : 0;
    if (Math.abs(B[k] - A[k]) < 1) { toast('Both points lie on the same ' + (horiz ? 'height' : 'line') + ' – a stem hint needs two edges.', 'warn', 2500); changed('view'); return true; }
    const [o, t] = A[k] <= B[k] ? [h0.a, h0.b] : [h0.b, h0.a];
    if ((L.hints || []).some((h) => !h.ghost && !h.raw && !h.tt && !!h.h === horiz && sameRef(h.o, o) && sameRef(h.t, t))) { toast('This hint exists already.', 'info', 1500); changed('view'); return true; }
    editLayer(horiz ? 'Add Horizontal Hint' : 'Add Vertical Hint', (L2) => { L2.hints = (L2.hints || []).concat([{ h: horiz, o: o.slice(), t: t.slice() }]); });
    return true;
  }
  if (Math.hypot(p[0] - h0.start[0], p[1] - h0.start[1]) > 4 / s) { changed('view'); return true; } // ins Leere gezogen
  const gi = (L.hints || []).findIndex((h) => h.ghost && !h.raw && sameRef(h.o, h0.a));
  if (gi >= 0) editLayer('Flip Ghost Hint', (L2) => { const h = L2.hints[gi]; h.ghost = h.ghost === 'top' ? 'bottom' : 'top'; });
  else { const side = sideOf(L, h0.a); editLayer('Add Ghost Hint', (L2) => { L2.hints = (L2.hints || []).concat([{ h: true, o: h0.a.slice(), ghost: side }]); }); }
  return true;
}
function draw(ctx, T, s) {
  if (!H) return; const L = activeLayer(); if (!L) return; const A = pt(L, H.a); if (!A) return;
  const end = H.b ? pt(L, H.b).a : H.p; const horiz = horizOf(A.a, end); const p = app.font.project;
  ctx.save(); ctx.fillStyle = 'rgba(214,137,16,0.16)'; ctx.strokeStyle = 'rgba(214,137,16,0.9)'; ctx.lineWidth = 1;
  if (H.b) {
    if (horiz) { const a = T([0, A.a[1]]), b = T([L.width, end[1]]); ctx.fillRect(a[0], Math.min(a[1], b[1]), b[0] - a[0], Math.abs(b[1] - a[1])); }
    else { const a = T([A.a[0], p.ascender]), b = T([end[0], p.descender]); ctx.fillRect(Math.min(a[0], b[0]), a[1], Math.abs(b[0] - a[0]), b[1] - a[1]); }
  }
  const a = T(A.a), b = T(end); ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
  for (const q of [a].concat(H.b ? [b] : [])) { ctx.beginPath(); ctx.arc(q[0], q[1], 6, 0, Math.PI * 2); ctx.stroke(); }
  const d = Math.round(Math.abs(horiz ? end[1] - A.a[1] : end[0] - A.a[0]));
  const txt = (H.b ? (horiz ? 'Horizontal hint ' : 'Vertical hint ') : (horiz ? 'Horizontal · ' : 'Vertical · ')) + d;
  ctx.font = '11px system-ui, "Segoe UI", sans-serif'; const w = ctx.measureText(txt).width + 10; ctx.fillStyle = '#dde8fa'; ctx.fillRect(b[0] + 10, b[1] + 6, w, 18); ctx.fillStyle = '#1f4fae'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, b[0] + 15, b[1] + 15);
  ctx.restore();
}
export function initHintTool() {
  EXTRA_TOOLS.add('hint'); toolHooks.hint = { down, move, up, draw };
  window.__ffHint = { hintAt };
}
export const HINT_TOOL = { id: 'hint', label: 'Hint (drag from edge to edge: stem hint · click a point: ghost hint · click a ghost mark: top ↔ bottom · Alt-click: remove)', key: 'Shift+H' };
export const HINT_ICON = '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M3 5.5 H17 M3 14.5 H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M10 6.5 V13.5 M8 8.5 L10 6.5 L12 8.5 M8 11.5 L10 13.5 L12 11.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
