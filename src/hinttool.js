// Ductus – Hint-Werkzeug (Umschalt+H): PostScript-Hints von Hand setzen
// Ziehen von einem Punkt zu einem zweiten Punkt = Stamm-Hint (überwiegend senkrecht gezogen → horizontaler Hint, sonst vertikal).
// Klick auf einen Punkt = Ghost Hint (oben/unten nach Lage in der Form); Klick auf einen Ghost Hint oder seine Marke = oben ↔ unten.
// Alt-Klick auf einen Punkt oder eine Hint-Marke entfernt die Hints dort. Hints wirken beim OTF/CFF-Export.
// Auswahl wie Glyphs (Handbuch F19–F21): Klick auf eine Hint-Marke wählt (Umschalt = mehrere, Tab/Umschalt+Tab = nächster/voriger),
// Info-Feld mit Position/Breite/Knoten, Ziehen an den blauen Markern bindet das Ende an einen anderen Knoten; Entf löscht.
import { app, activeLayer, editLayer, toast, changed, onChange, activeGlyphName, curTab } from './app.js';
import { EXTRA_TOOLS, toolHooks } from './tools.js';
import { evApi, evHooks } from './editview.js';

let H = null; let DR = null; const SEL = new Set(); let selKey = '';
const ckSel = () => { const k = (activeGlyphName() || '') + '|' + app.master; if (k !== selKey) { selKey = k; SEL.clear(); DR = null; } };
const psHints = (L) => (L && L.hints || []).map((h, k) => [h, k]).filter(([h]) => !h.raw && !h.tt);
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
  const L = activeLayer(); if (!L) return; const tol = 8 / s; ckSel();
  if (!e.altKey) for (const k of SEL) { const h = L.hints && L.hints[k]; if (!h) continue; for (const end of h.ghost ? ['o'] : ['o', 't']) { const q = pt(L, h[end]); if (q && Math.hypot(q.a[0] - p[0], q.a[1] - p[1]) <= 9 / s) { DR = { k, end, p, b: null }; H = null; return; } } }
  const n = nearNode(L, p, tol);
  if (!n) {
    const k = hintAt(L, p, s); if (k < 0) { H = null; if (!e.shiftKey && SEL.size) { SEL.clear(); changed('view'); } return; }
    if (e.altKey) { SEL.clear(); editLayer('Remove Hint', (L2) => { L2.hints.splice(k, 1); if (!L2.hints.length) delete L2.hints; }); return; }
    const only = SEL.size === 1 && SEL.has(k);
    if (e.shiftKey) { if (SEL.has(k)) SEL.delete(k); else SEL.add(k); } else { SEL.clear(); SEL.add(k); }
    if (only && !e.shiftKey && L.hints[k].ghost) editLayer('Flip Ghost Hint', (L2) => { const h = L2.hints[k]; h.ghost = h.ghost === 'top' ? 'bottom' : 'top'; }); /* zweiter Klick auf gewählten Ghost Hint: oben ↔ unten */
    changed('view'); H = null; return;
  }
  if (e.altKey) {
    const at = (h) => sameRef(h.o, n) || sameRef(h.t, n); const cnt = (L.hints || []).filter((h) => !h.raw && !h.tt && at(h)).length;
    if (cnt) editLayer('Remove Hints', (L2) => { L2.hints = L2.hints.filter((h) => h.raw || h.tt || !at(h)); if (!L2.hints.length) delete L2.hints; }); else toast('No hint at this point.', 'info', 1500);
    H = null; return;
  }
  H = { a: n, start: p, p, b: null };
}
function move(e, p) {
  if (DR) { const L = activeLayer(); if (!L) return false; const s = app.tabs[app.tab].view.s; DR.p = p; DR.b = nearNode(L, p, 8 / s); changed('view'); return true; }
  if (!H) return false; const L = activeLayer(); if (!L) return false;
  const s = app.tabs[app.tab].view.s; H.p = p; H.b = nearNode(L, p, 8 / s, H.a); changed('view'); return true;
}
// Ende eines Hints an einen anderen Knoten binden (Handbuch F21)
function rebind(k, end, n) {
  const L = activeLayer(); const h = L && L.hints && L.hints[k]; if (!h || !n) return false;
  if (h.ghost) { editLayer('Move Hint', (L2) => { L2.hints[k].o = n.slice(); }); return true; }
  const other = h[end === 'o' ? 't' : 'o']; if (sameRef(other, n)) return false; const ax = h.h ? 1 : 0;
  const A = pt(L, end === 'o' ? n : h.o), B = pt(L, end === 't' ? n : h.t); if (!A || !B) return false;
  if (Math.abs(A.a[ax] - B.a[ax]) < 1) { toast('Both ends would lie on the same ' + (h.h ? 'height' : 'line') + '.', 'warn', 2200); return false; }
  editLayer('Move Hint', (L2) => { const x = L2.hints[k]; x[end] = n.slice(); const a = pt(L2, x.o).a[ax], b = pt(L2, x.t).a[ax]; if (a > b) { const t = x.o; x.o = x.t; x.t = t; } });
  return true;
}
function up(e, p, s) {
  if (DR) { const d = DR; DR = null; if (d.b) rebind(d.k, d.end, d.b); changed('view'); return true; }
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
// gewählte Hints: Band in Blau + blaue Marker an den gebundenen Knoten
function drawSel(ctx, T, L) {
  const p = app.font.project; ctx.save();
  for (const k of SEL) { const h = L.hints && L.hints[k]; if (!h || h.raw || h.tt) continue; const A = pt(L, h.o); if (!A) continue;
    ctx.fillStyle = 'rgba(47,111,223,0.12)'; ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.5;
    if (h.ghost) { const a = T([0, A.a[1]]), b = T([L.width, A.a[1]]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    else { const B = pt(L, h.t); if (!B) continue; if (h.h) { const a = T([0, A.a[1]]), b = T([L.width, B.a[1]]); ctx.fillRect(a[0], Math.min(a[1], b[1]), b[0] - a[0], Math.abs(b[1] - a[1])); }
      else { const a = T([A.a[0], p.ascender]), b = T([B.a[0], p.descender]); ctx.fillRect(Math.min(a[0], b[0]), a[1], Math.abs(b[0] - a[0]), b[1] - a[1]); } }
    for (const end of h.ghost ? ['o'] : ['o', 't']) { const q = pt(L, h[end]); if (!q) continue; const c = T(q.a); const up = h.h ? (end === 'o') : true; const r = 7;
      ctx.fillStyle = '#2f6fdf'; ctx.beginPath(); if (h.h) { ctx.moveTo(c[0] - r, c[1] + (end === 'o' ? r : -r)); ctx.lineTo(c[0] + r, c[1] + (end === 'o' ? r : -r)); } else { ctx.moveTo(c[0] + (end === 'o' ? -r : r), c[1] - r); ctx.lineTo(c[0] + (end === 'o' ? -r : r), c[1] + r); } ctx.lineTo(c[0], c[1]); ctx.closePath(); ctx.fill(); void up; } }
  if (DR) { const h = L.hints && L.hints[DR.k]; const q = h && pt(L, h[DR.end]); if (q) { const a = T(q.a), b = DR.b ? T(pt(L, DR.b).a) : T(DR.p); ctx.setLineDash([4, 3]); ctx.strokeStyle = '#2f6fdf'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]); if (DR.b) { ctx.beginPath(); ctx.arc(b[0], b[1], 7, 0, Math.PI * 2); ctx.stroke(); } } }
  ctx.restore();
}
function draw(ctx, T, s) {
  { const L = activeLayer(); ckSel(); if (L && SEL.size) drawSel(ctx, T, L); }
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
// ---- Info-Feld des gewählten PS-Hints (Handbuch F20): Art, Position, Breite, Knoten; Werte ändern bindet an den Knoten mit diesem Wert ----
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const toolOn = () => app.tool === 'hint' && curTab() && curTab().type === 'edit';
/* wie Glyphs 4: auch im Auswahl-Werkzeug lassen sich Hints über ihr Zahlen-Etikett wählen, per Info-Feld ändern, Marker ziehen, Tab/Entf */
const selOn = () => app.tool === 'select' && app.settings.showHints !== false && curTab() && curTab().type === 'edit';
const active = () => toolOn() || (selOn() && SEL.size > 0);
function nodeAtValue(L, ax, v, skip) { let best = null, bd = 0.51; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (skip && sameRef(skip, [ci, i])) return; const d = Math.abs(q.a[ax] - v); if (d < bd) { bd = d; best = [ci, i]; } })); return best; }
function renderBox() {
  const wrap = document.getElementById('editWrap'); if (!wrap) return; let box = document.getElementById('psHintBox'); ckSel();
  const L = activeLayer(); const k = SEL.size === 1 ? [...SEL][0] : null; const h = active() && L && k != null && L.hints ? L.hints[k] : null;
  if (!active() || !SEL.size || (k != null && (!h || h.raw || h.tt))) { if (box) box.hidden = true; return; }
  if (!box) { box = document.createElement('div'); box.id = 'psHintBox'; box.className = 'ttHint psHint'; wrap.appendChild(box);
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
    box.addEventListener('change', (e) => { const t = e.target; const L2 = activeLayer(); const k2 = SEL.size === 1 ? [...SEL][0] : null; const x = L2 && k2 != null && L2.hints && L2.hints[k2]; if (!x) return; const ax = x.h ? 1 : 0;
      if (t.id === 'phGhost') { editLayer('Ghost Hint', (L3) => { L3.hints[k2].ghost = t.value; }); return; }
      if (t.id === 'phPos') { const n = nodeAtValue(L2, ax, +t.value, x.ghost ? null : x.t); if (!n) { toast('No point at ' + t.value + ' in this glyph.', 'warn', 2000); renderBox(); return; } rebind(k2, 'o', n); return; }
      if (t.id === 'phW') { const a = pt(L2, x.o); const n = a && nodeAtValue(L2, ax, a.a[ax] + (+t.value), x.o); if (!n) { toast('No point at that distance.', 'warn', 2000); renderBox(); return; } rebind(k2, 't', n); return; }
      if (t.id === 'phO' || t.id === 'phT') { const m = /^(\d+)\D+(\d+)$/.exec(t.value.trim()); const n = m && [+m[1], +m[2]]; if (!n || !pt(L2, n)) { toast('Write path and point number, e.g. 0:3.', 'warn', 2200); renderBox(); return; } rebind(k2, t.id === 'phO' ? 'o' : 't', n); } }); }
  let html;
  if (k == null) html = '<b>' + SEL.size + ' hints</b><span>selected · Delete removes them</span>';
  else { const A = pt(L, h.o); const B = h.ghost ? null : pt(L, h.t); const ax = h.h ? 1 : 0; const pos = A ? Math.round(A.a[ax] * 10) / 10 : '';
    html = '<i style="background:#2f6fdf"></i><b>' + (h.ghost ? 'Ghost' : h.h ? 'Horizontal' : 'Vertical') + '</b>';
    html += '<label>Pos <input id="phPos" type="number" value="' + pos + '" title="Position (binds to the point with this value)"></label>';
    if (h.ghost) html += '<select id="phGhost"><option value="top"' + (h.ghost === 'top' ? ' selected' : '') + '>Top</option><option value="bottom"' + (h.ghost === 'bottom' ? ' selected' : '') + '>Bottom</option></select>';
    else html += '<label>Width <input id="phW" type="number" value="' + (A && B ? Math.round((B.a[ax] - A.a[ax]) * 10) / 10 : '') + '" title="Width (binds the second end to the point at this distance)"></label>';
    html += '<label>Node <input id="phO" class="phN" value="' + esc(h.o.join(':')) + '" title="First point: path:point"></label>' + (h.ghost ? '' : '<label>to <input id="phT" class="phN" value="' + esc(h.t.join(':')) + '" title="Second point: path:point"></label>'); }
  if (box.dataset.sig !== html) { box.dataset.sig = html; box.innerHTML = html; } box.hidden = false;
}
function onKey(e) {
  if (!active() || e.ctrlKey || e.metaKey || e.altKey) return; const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
  if (document.querySelector('.dlg, .modal')) return; const L = activeLayer(); if (!L) return; ckSel(); const list = psHints(L).map(([, k]) => k);
  if (e.key === 'Tab' && list.length) { const cur = SEL.size ? [...SEL][SEL.size - 1] : -1; const i = list.indexOf(cur); const n = list[((i < 0 ? (e.shiftKey ? 0 : -1) : i) + (e.shiftKey ? -1 : 1) + list.length) % list.length]; SEL.clear(); SEL.add(n); changed('view'); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && SEL.size) { const ks = new Set(SEL); SEL.clear(); editLayer(ks.size > 1 ? 'Remove Hints' : 'Remove Hint', (L2) => { L2.hints = L2.hints.filter((_, j) => !ks.has(j)); if (!L2.hints.length) delete L2.hints; }); }
  else if (e.key === 'Escape' && SEL.size) { SEL.clear(); changed('view'); }
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}
function selectToolHooks() {
  const cv = evApi.canvas && evApi.canvas(); if (!cv) { if ((selectToolHooks.n = (selectToolHooks.n || 0) + 1) < 50) setTimeout(selectToolHooks, 200); return; } if (cv.__hintSel) return; cv.__hintSel = true; let drag = false;
  const sc = () => (app.tabs[app.tab] && app.tabs[app.tab].view ? app.tabs[app.tab].view.s : 1);
  cv.addEventListener('pointerdown', (e) => { if (!selOn() || e.button !== 0 || e.ctrlKey || e.metaKey) return; const L = activeLayer(); if (!L || !(L.hints || []).length) return; ckSel(); const p = evApi.local(e); const s = sc();
    let onMarker = false; if (!e.altKey) for (const k of SEL) { const h = L.hints[k]; if (!h) continue; for (const end of h.ghost ? ['o'] : ['o', 't']) { const q = pt(L, h[end]); if (q && Math.hypot(q.a[0] - p[0], q.a[1] - p[1]) <= 9 / s) onMarker = true; } }
    const k = hintAt(L, p, s); if (!onMarker && k < 0) { if (SEL.size && !e.shiftKey) { SEL.clear(); changed('view'); } return; }
    if (!onMarker && e.altKey) return; e.stopImmediatePropagation(); e.preventDefault();
    if (onMarker) { down(e, p, s); drag = !!DR; return; }
    if (e.shiftKey) { if (SEL.has(k)) SEL.delete(k); else SEL.add(k); } else { SEL.clear(); SEL.add(k); } app.sel.clear(); changed('sel'); changed('view'); }, true);
  window.addEventListener('pointermove', (e) => { if (!drag || !DR) return; move(e, evApi.local(e)); e.stopImmediatePropagation(); }, true);
  window.addEventListener('pointerup', (e) => { if (!drag) return; drag = false; up(e, evApi.local(e), sc()); e.stopImmediatePropagation(); }, true);
  evHooks.activeOver.push((ctx, it, T, L) => { if (selOn() && SEL.size && L === activeLayer()) { ckSel(); drawSel(ctx, T, L); } });
}
export function initHintTool() {
  setTimeout(selectToolHooks, 0);
  EXTRA_TOOLS.add('hint'); toolHooks.hint = { down, move, up, draw };
  window.addEventListener('keydown', onKey, true); onChange(() => renderBox());
  window.__ffHint = { hintAt, sel: () => [...SEL] };
}
export const HINT_TOOL = { id: 'hint', label: 'Hint (drag from edge to edge: stem hint · click a point: ghost hint · click a hint mark: select, Shift for more, Tab next · drag the blue markers to another point · Alt-click: remove)', key: 'Shift+H' };
export const HINT_ICON = '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M3 5.5 H17 M3 14.5 H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M10 6.5 V13.5 M8 8.5 L10 6.5 L12 8.5 M8 11.5 L10 13.5 L12 11.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
