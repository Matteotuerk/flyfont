// Ductus – PostScript-Hints von Hand bearbeiten (wie in Glyphs): Hint an seiner Marke anklicken = auswählen,
// Entf löscht ihn, Marke einer Kante auf einen anderen Punkt ziehen = Kante neu anhängen, Doppelklick auf die Marke
// wechselt waagrecht ↔ senkrecht. Ghost Hints lassen sich ebenso auswählen, löschen und anhängen.
import { app, activeLayer, editLayer, curTab, changed } from './app.js';
import { evHooks, evApi } from './editview.js';

export const hsel = { k: null }; // Index in L.hints
let drag = null;
const isPS = (h) => h && !h.raw && !h.tt && (h.ghost || h.o && h.t);
const ptOf = (L, ref) => L.paths[ref[0]] && L.paths[ref[0]].pts[ref[1]];
const shown = () => app.settings.showHints !== false && curTab() && curTab().type === 'edit' && (app.tool === 'select' || app.tool === 'draw');

// Bildschirmlage der Marken: [{k, edge, x, y}]
function marks(L) {
  const it = evApi.activeItem(); if (!it) return []; const p = app.font.project; const out = []; const S = (q) => evApi.toScreen(q, it);
  (L.hints || []).forEach((h, k) => { if (!isPS(h)) return;
    const a = ptOf(L, h.o), b = h.t && ptOf(L, h.t); if (!a) return;
    if (h.ghost) { const A = S([0, a.a[1]]); out.push({ k, edge: 'o', x: A[0] - 12, y: A[1] }); return; }
    if (!b) return;
    if (h.h) { const A = S([0, a.a[1]]), B = S([0, b.a[1]]); out.push({ k, edge: 'o', x: A[0] - 5, y: A[1] }, { k, edge: 't', x: B[0] - 5, y: B[1] }); }
    else { const A = S([a.a[0], p.descender]), B = S([b.a[0], p.descender]); out.push({ k, edge: 'o', x: A[0], y: A[1] + 5 }, { k, edge: 't', x: B[0], y: B[1] + 5 }); }
  });
  return out;
}
function markAt(e) {
  const L = activeLayer(); if (!L || !shown()) return null; const r = evApi.canvas().getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, bd = 7; for (const m of marks(L)) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = m; } } return best;
}
function nodeNear(e, L) {
  const it = evApi.activeItem(); const r = evApi.canvas().getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 10;
  L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { const S = evApi.toScreen(q.a, it); const d = Math.hypot(S[0] - x, S[1] - y); if (d < bd) { bd = d; best = [ci, i]; } })); return best;
}

function onDown(e) {
  if (e.button !== 0) return; const m = markAt(e);
  if (!m) { if (hsel.k != null) { hsel.k = null; changed('view'); } return; }
  e.preventDefault(); e.stopImmediatePropagation();
  const now = Date.now(); if (lastDown && lastDown.k === m.k && lastDown.edge === m.edge && now - lastDown.t < 450) { lastDown = null; drag = null; toggleDir(m); return; } lastDown = { k: m.k, edge: m.edge, t: now }; // Doppelklick
  hsel.k = m.k; drag = { m, cur: null }; app.sel.clear(); changed('sel');
}
function onMove(e) { if (!drag) return; e.stopImmediatePropagation(); const r = evApi.canvas().getBoundingClientRect(); drag.cur = [e.clientX - r.left, e.clientY - r.top]; changed('view'); }
function onUp(e) {
  if (!drag) return; e.stopImmediatePropagation(); const d = drag; drag = null; const L = activeLayer(); if (!d.cur || !L) { changed('view'); return; }
  const n = nodeNear(e, L); const h = L.hints[d.m.k]; if (!n || !h) { changed('view'); return; }
  if (JSON.stringify(h[d.m.edge]) === JSON.stringify(n)) { changed('view'); return; }
  editLayer('Move Hint', (LL) => { const x = LL.hints[d.m.k]; x[d.m.edge] = n.slice(); if (x.t && !x.ghost) { const a = ptOf(LL, x.o), b = ptOf(LL, x.t); const c = x.h ? 1 : 0; if (a && b && a.a[c] > b.a[c]) { const t = x.o; x.o = x.t; x.t = t; } } });
}
let lastDown = null;
function onDbl(e) { const m = markAt(e); if (m) { e.preventDefault(); e.stopImmediatePropagation(); } }
function toggleDir(m) {
  const L = activeLayer(); const h = L.hints[m.k]; if (!h || h.ghost) return;
  editLayer(h.h ? 'Make Vertical Hint' : 'Make Horizontal Hint', (LL) => { const x = LL.hints[m.k]; x.h = !x.h; const a = ptOf(LL, x.o), b = ptOf(LL, x.t); const c = x.h ? 1 : 0; if (a && b && a.a[c] > b.a[c]) { const t = x.o; x.o = x.t; x.t = t; } });
}
function onKey(e) {
  if (hsel.k == null || !shown()) return; const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if (e.key === 'Escape') { hsel.k = null; changed('view'); return; }
  if (e.key !== 'Delete' && e.key !== 'Backspace') return; e.preventDefault(); e.stopImmediatePropagation(); const k = hsel.k; hsel.k = null;
  editLayer('Delete Hint', (LL) => { LL.hints.splice(k, 1); if (!LL.hints.length) LL.hints = []; });
}
function drawSel(ctx, it, T, L) {
  if (!shown()) return; const ms = marks(L);
  ctx.save(); for (const m of ms) { const on = m.k === hsel.k; ctx.beginPath(); ctx.arc(m.x, m.y, on ? 4 : 3, 0, Math.PI * 2); ctx.fillStyle = on ? 'rgba(214,137,16,0.95)' : '#fff'; ctx.fill(); ctx.strokeStyle = 'rgba(214,137,16,0.9)'; ctx.lineWidth = 1.2; ctx.stroke(); }
  const h = hsel.k != null && (L.hints || [])[hsel.k];
  if (h && isPS(h) && !h.ghost) { const a = ptOf(L, h.o), b = ptOf(L, h.t); if (a && b) { const p = app.font.project; ctx.fillStyle = 'rgba(214,137,16,0.22)';
    if (h.h) { const A = T([0, a.a[1]]), B = T([L.width, b.a[1]]); ctx.fillRect(A[0], Math.min(A[1], B[1]), B[0] - A[0], Math.abs(B[1] - A[1])); }
    else { const A = T([a.a[0], p.ascender]), B = T([b.a[0], p.descender]); ctx.fillRect(Math.min(A[0], B[0]), A[1], Math.abs(B[0] - A[0]), B[1] - A[1]); }
    ctx.font = '600 11px system-ui, "Segoe UI", sans-serif'; ctx.fillStyle = 'rgba(160,100,10,0.95)'; const w = Math.round(Math.abs(h.h ? b.a[1] - a.a[1] : b.a[0] - a.a[0])); const S = h.h ? T([0, (a.a[1] + b.a[1]) / 2]) : T([(a.a[0] + b.a[0]) / 2, p.descender]);
    ctx.textAlign = h.h ? 'right' : 'center'; ctx.textBaseline = h.h ? 'middle' : 'top'; ctx.fillText(String(w), h.h ? S[0] - 14 : S[0], h.h ? S[1] : S[1] + 12); } }
  if (drag && drag.cur) { ctx.strokeStyle = 'rgba(214,137,16,0.9)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(drag.m.x, drag.m.y); ctx.lineTo(drag.cur[0], drag.cur[1]); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
}

export function initHintEdit() {
  const cv = evApi.canvas(); if (!cv) return setTimeout(initHintEdit, 100);
  cv.addEventListener('pointerdown', onDown, true); window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true); cv.addEventListener('dblclick', onDbl, true);
  window.addEventListener('keydown', onKey, true); evHooks.activeOver.push(drawSel);
}
