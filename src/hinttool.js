// Ductus – Hint-Werkzeug (Umschalt+H): PostScript-Hints von Hand setzen
// Ziehen von einem Punkt zu einem zweiten Punkt = Stamm-Hint (überwiegend senkrecht gezogen → horizontaler Hint, sonst vertikal).
// Klick auf einen Punkt = Ghost Hint (oben/unten nach Lage in der Form); Klick auf einen Ghost Hint oder seine Marke = oben ↔ unten.
// Alt-Klick auf einen Punkt oder eine Hint-Marke entfernt die Hints dort. Hints wirken beim OTF/CFF-Export.
// Auswahl wie Glyphs (Handbuch F19–F21): Klick auf eine Hint-Marke wählt (Umschalt = mehrere, Tab/Umschalt+Tab = nächster/voriger),
// Info-Feld mit Position/Breite/Knoten, Ziehen an den blauen Markern bindet das Ende an einen anderen Knoten; Entf löscht.
import { app, activeLayer, editLayer, toast, changed, onChange, activeGlyphName, curTab, cmdById } from './app.js';
import { replaceCmd } from './extras.js';
import { EXTRA_TOOLS, toolHooks } from './tools.js';
import { evApi, evHooks } from './editview.js';
import { hintGeom, hintBadges, drawBadge, HINT_COL } from './hinting.js';

let H = null; let DR = null; const SEL = new Set(); let selKey = '';
const ckSel = () => { const k = (activeGlyphName() || '') + '|' + app.master; if (k !== selKey) { selKey = k; SEL.clear(); DR = null; } };
const psHints = (L) => (L && L.hints || []).map((h, k) => [h, k]).filter(([h]) => !h.raw && !h.tt);
const pt = (L, r) => (r && L.paths[r[0]] && L.paths[r[0]].pts[r[1]]) || null;
const sameRef = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
function nearNode(L, p, tol, skip) {
  let best = null, bd = tol;
  L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (skip && skip[0] === ci && skip[1] === i) return; const d = Math.hypot(q.a[0] - p[0], q.a[1] - p[1]); if (d <= bd) { bd = d; best = [ci, i]; } }));
  return best;
}
// Treffer auf dem Zahlen-Etikett eines Hints (Handbuch: „Select a hint by clicking its gray number badge“)
const mOf = () => { const p = app.font.project; return (p.masters || []).find((x) => x.name === app.master) || {}; };
const descOf = () => +(mOf().descender ?? app.font.project.descender ?? -200), ascOf = () => +(mOf().ascender ?? app.font.project.ascender ?? 800);
function hintAt(L, p, s) {
  const bs = hintBadges(L, s, descOf(), ascOf()); const pad = 2 / s;
  for (let i = bs.length - 1; i >= 0; i--) { const b = bs[i]; if (p[0] >= b.x0 - pad && p[0] <= b.x1 + pad && p[1] >= b.y0 - pad && p[1] <= b.y1 + pad) return b.k; }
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
  const p = app.font.project; ctx.save(); const s = Math.abs(T([1, 0])[0] - T([0, 0])[0]) || 1; const bs = hintBadges(L, s, descOf(), ascOf());
  for (const k of SEL) { const h = L.hints && L.hints[k]; if (!h || h.raw || h.tt) continue; const g = hintGeom(L, h); if (!g) continue;
    ctx.fillStyle = 'rgba(47,111,223,0.12)'; ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.5;
    if (h.ghost) { const a = T([0, g.pos]), b = T([L.width, g.pos]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    else if (h.h) { const a = T([0, g.pos]), b = T([L.width, g.pos + g.w]); ctx.fillRect(a[0], Math.min(a[1], b[1]), b[0] - a[0], Math.abs(b[1] - a[1])); }
    else { const a = T([g.pos, p.ascender]), b = T([g.pos + g.w, p.descender]); ctx.fillRect(Math.min(a[0], b[0]), a[1], Math.abs(b[0] - a[0]), b[1] - a[1]); }
    const bd = bs.find((x) => x.k === k); if (bd) drawBadge(ctx, T, bd, true);
    /* Handbuch: blauer Kreis = Ursprung, Dreieck = Größe und Richtung (bei freien Werten an der Glyphenkante) */
    const at = (end) => { const q = h.free ? null : pt(L, h[end]); if (q) return q.a; const v = end === 'o' ? g.pos : g.pos + g.w; return h.h || h.ghost ? [0, v] : [v, ascOf()]; };
    const o = T(at('o')); ctx.fillStyle = '#2f6fdf'; ctx.beginPath(); ctx.arc(o[0], o[1], 5, 0, Math.PI * 2); ctx.fill();
    if (h.ghost) { const d = h.ghost === 'top' ? -1 : 1; ctx.beginPath(); ctx.moveTo(o[0] - 5, o[1] + d * 4); ctx.lineTo(o[0] + 5, o[1] + d * 4); ctx.lineTo(o[0], o[1] + d * 12); ctx.closePath(); ctx.fill(); }
    else { const c = T(at('t')); const r = 7; const sg = g.w >= 0 ? 1 : -1; ctx.beginPath(); if (h.h) { ctx.moveTo(c[0] - r, c[1] + sg * r); ctx.lineTo(c[0] + r, c[1] + sg * r); } else { ctx.moveTo(c[0] - sg * r, c[1] - r); ctx.lineTo(c[0] - sg * r, c[1] + r); } ctx.lineTo(c[0], c[1]); ctx.closePath(); ctx.fill(); } }
  if (DR) { const h = L.hints && L.hints[DR.k]; const q = h && pt(L, h[DR.end]); if (q) { const a = T(q.a), b = DR.b ? T(pt(L, DR.b).a) : T(DR.p); ctx.setLineDash([4, 3]); ctx.strokeStyle = '#2f6fdf'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]); if (DR.b) { ctx.beginPath(); ctx.arc(b[0], b[1], 7, 0, Math.PI * 2); ctx.stroke(); } } }
  ctx.restore(); void HINT_COL;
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
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-ghost]'); if (!b) return; const k2 = SEL.size === 1 ? [...SEL][0] : null; if (k2 == null) return; editLayer('Ghost Hint', (L3) => { if (L3.hints[k2]) L3.hints[k2].ghost = b.dataset.ghost; }); }); /* FT3-134: Pfeil hoch/runter */
    box.addEventListener('change', (e) => { const t = e.target; const L2 = activeLayer(); const k2 = SEL.size === 1 ? [...SEL][0] : null; const x = L2 && k2 != null && L2.hints && L2.hints[k2]; if (!x) return; const ax = x.h ? 1 : 0;
      /* Handbuch: Werte im Info-Feld frei änderbar (FT3-130) – liegt dort ein Knoten, bindet der Hint daran, sonst behält er den freien Wert */
      const g0 = hintGeom(L2, x); const v = +t.value; if ((t.id === 'phPos' || t.id === 'phW') && (t.value.trim() === '' || isNaN(v) || !g0)) { renderBox(); return; }
      const setFree = (pos, w) => editLayer('Edit Hint', (L3) => { const y = L3.hints[k2]; delete y.o; delete y.t; y.free = y.ghost ? [pos] : [pos, w]; });
      if (t.id === 'phPos') { if (x.free) return setFree(v, g0.w); const n = nodeAtValue(L2, ax, v, x.ghost ? null : x.t); if (n && rebind(k2, 'o', n)) return; return setFree(v, x.ghost ? 0 : g0.pos + g0.w - v); }
      if (t.id === 'phW') { if (x.free) return setFree(g0.pos, v); const a = pt(L2, x.o); const n = a && nodeAtValue(L2, ax, a.a[ax] + v, x.o); if (n && rebind(k2, 't', n)) return; return setFree(g0.pos, v); }
      if (t.id === 'phO' || t.id === 'phT') { const m = /^(\d+)\D+(\d+)$/.exec(t.value.trim()); const n = m && [+m[1], +m[2]]; if (!n || !pt(L2, n)) { toast('Write path and point number, e.g. 0:3.', 'warn', 2200); renderBox(); return; } rebind(k2, t.id === 'phO' ? 'o' : 't', n); } }); }
  let html;
  if (k == null) html = '<b>' + SEL.size + ' hints</b><span>selected · Delete removes them</span>';
  else { const g = hintGeom(L, h); const pos = g ? Math.round(g.pos * 10) / 10 : '';
    html = '<i style="background:#2f6fdf"></i><b>' + (h.ghost ? 'Ghost' : h.h ? 'Horizontal' : 'Vertical') + '</b>';
    html += '<label>Pos <input id="phPos" type="number" value="' + pos + '" title="Position (binds to the point with this value)"></label>';
    if (h.ghost) html += '<span class="phDir"><button data-ghost="top" class="' + (h.ghost === 'top' ? 'on' : '') + '" title="Top ghost hint">↑</button><button data-ghost="bottom" class="' + (h.ghost === 'bottom' ? 'on' : '') + '" title="Bottom ghost hint">↓</button></span>';
    else html += '<label>Width <input id="phW" type="number" value="' + (g ? Math.round(g.w * 10) / 10 : '') + '" title="Width (links the second end to a point at this distance, if there is one)"></label>';
    if (!h.free) html += '<label>Node <input id="phO" class="phN" value="' + esc(h.o.join(':')) + '" title="First point: path:point"></label>' + (h.ghost ? '' : '<label>to <input id="phT" class="phN" value="' + esc(h.t.join(':')) + '" title="Second point: path:point"></label>'); else html += '<span class="phFree" title="Not linked to points">free</span>'; }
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
/* Stamm-Hint → Ghost Hint: an der Kante, die außen an der Form liegt (oben → Top Ghost an der oberen Kante, sonst Bottom Ghost an der unteren) */
function makeGhost(k) { const L = activeLayer(); const h = L && L.hints && L.hints[k]; if (!h || h.ghost || !h.h) return; const g = hintGeom(L, h); if (!g) return;
  const lo = Math.min(g.pos, g.pos + g.w), hi = Math.max(g.pos, g.pos + g.w); const loRef = g.w >= 0 ? h.o : h.t, hiRef = g.w >= 0 ? h.t : h.o;
  let top; if (!h.free && hiRef && L.paths[hiRef[0]]) top = sideOf(L, hiRef) === 'top' && sideOf(L, loRef) === 'top'; else { const p = app.font.project; const m = (p.masters || []).find((x) => x.name === app.master) || {}; top = lo > (+(m.xHeight ?? p.xHeight ?? 500)) / 2; }
  editLayer('Make Ghost Hint', (L2) => { const x = L2.hints[k]; const ref = top ? hiRef : loRef; const nx = { h: true, ghost: top ? 'top' : 'bottom' }; if (h.free || !ref) nx.free = [top ? hi : lo]; else nx.o = ref.slice(); L2.hints[k] = nx; void x; }); }
function makeStem(k) { const L = activeLayer(); const h = L && L.hints && L.hints[k]; if (!h || !h.ghost) return; const g = hintGeom(L, h); if (!g) return; const w = h.ghost === 'top' ? -20 : 20;
  editLayer('Make Stem Hint', (L2) => { L2.hints[k] = { h: true, free: [g.pos + Math.min(0, w), Math.abs(w)] }; }); }
function selectToolHooks() {
  const cv = evApi.canvas && evApi.canvas(); if (!cv) { if ((selectToolHooks.n = (selectToolHooks.n || 0) + 1) < 50) setTimeout(selectToolHooks, 200); return; } if (cv.__hintSel) return; cv.__hintSel = true; let drag = false;
  const sc = () => (app.tabs[app.tab] && app.tabs[app.tab].view ? app.tabs[app.tab].view.s : 1);
  cv.addEventListener('pointerdown', (e) => { if (!selOn() || e.button !== 0 || e.ctrlKey || e.metaKey) return; const L = activeLayer(); if (!L || !(L.hints || []).length) return; ckSel(); const p = evApi.local(e); const s = sc();
    let onMarker = false; if (!e.altKey) for (const k of SEL) { const h = L.hints[k]; if (!h) continue; for (const end of h.ghost ? ['o'] : ['o', 't']) { const q = pt(L, h[end]); if (q && Math.hypot(q.a[0] - p[0], q.a[1] - p[1]) <= 9 / s) onMarker = true; } }
    const k = hintAt(L, p, s); if (!onMarker && k < 0) { if (SEL.size && !e.shiftKey) { SEL.clear(); changed('view'); } return; }
    if (!onMarker && e.altKey) return; e.stopImmediatePropagation(); e.preventDefault();
    if (onMarker) { down(e, p, s); drag = !!DR; return; }
    if (e.shiftKey) { if (SEL.has(k)) SEL.delete(k); else SEL.add(k); } else { SEL.clear(); SEL.add(k); } app.sel.clear(); changed('sel'); changed('view'); }, true);
  /* Handbuch: Rechtsklick auf das Etikett › Make Ghost Hint (FT3-133) */
  cv.addEventListener('contextmenu', (e) => { if (!(selOn() || toolOn())) return; const L = activeLayer(); if (!L || !(L.hints || []).length) return; ckSel(); const p = evApi.local(e); const k = hintAt(L, p, sc()); if (k < 0) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!SEL.has(k)) { SEL.clear(); SEL.add(k); app.sel.clear(); changed('sel'); changed('view'); } const h = L.hints[k];
    const items = [{ label: 'Make Ghost Hint', disabled: !!h.ghost || !h.h, run: () => makeGhost(k) }, { label: 'Make Stem Hint', disabled: !h.ghost, run: () => makeStem(k) }, '-', { label: 'Delete Hint', run: () => { SEL.clear(); editLayer('Remove Hint', (L2) => { L2.hints.splice(k, 1); if (!L2.hints.length) delete L2.hints; }); } }];
    window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'hint', items, x: e.clientX, y: e.clientY } })); }, true);
  window.addEventListener('pointermove', (e) => { if (!drag || !DR) return; move(e, evApi.local(e)); e.stopImmediatePropagation(); }, true);
  window.addEventListener('pointerup', (e) => { if (!drag) return; drag = false; up(e, evApi.local(e), sc()); e.stopImmediatePropagation(); }, true);
  evHooks.activeOver.push((ctx, it, T, L) => { if (selOn() && SEL.size && L === activeLayer()) { ckSel(); drawSel(ctx, T, L); } });
}
/* FT3-122: Handbuch nennt für Stamm-Hints nur Punktpaare; ein einzelner Punkt + Add Vertical Hint wählt keinen zweiten Punkt selbst,
   sondern legt einen freien senkrechten Hint an diesem Punkt an (Breite = senkrechter Stamm des Masters), der im Info-Feld eingestellt wird */
function wrapVHint() {
  const old = cmdById.get('addVHint'); if (!old) return setTimeout(wrapVHint, 50); if (old.__fv) return; const run0 = old.run;
  const c = replaceCmd('addVHint', null, null, null, () => { const L = activeLayer(); const sn = [...app.sel].filter((k) => k[0] === 'n').map((k) => k.split(':').slice(1).map(Number));
    if (sn.length !== 1 || !L) return run0(); const q = L.paths[sn[0][0]] && L.paths[sn[0][0]].pts[sn[0][1]]; if (!q) return run0();
    const P = app.font.project; const mi = Math.max(0, app.font.masters.indexOf(app.master)); const m = (P.masters || [])[mi] || {}; const w = Math.round(+(m.stemV ?? P.stemV) || 80);
    let k = -1; editLayer('Add Vertical Hint', (L2) => { L2.hints = (L2.hints || []).concat([{ h: false, free: [Math.round(q.a[0]), w] }]); k = L2.hints.length - 1; });
    if (k >= 0) { SEL.clear(); SEL.add(k); changed('view'); } }, { enabled: old.enabled }); c.__fv = true;
}
export function initHintTool() {
  setTimeout(wrapVHint, 0);
  setTimeout(selectToolHooks, 0);
  EXTRA_TOOLS.add('hint'); toolHooks.hint = { down, move, up, draw };
  window.addEventListener('keydown', onKey, true); onChange(() => renderBox());
  window.__ffHint = { hintAt, sel: () => [...SEL], badges: () => { const L = activeLayer(); const t = app.tabs[app.tab]; const s = (t && t.view && t.view.s) || 1; return L ? hintBadges(L, s, descOf(), ascOf()).map((b) => ({ k: b.k, text: b.text, c: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] })) : []; } };
}
export const HINT_TOOL = { id: 'hint', label: 'Hint (drag from edge to edge: stem hint · click a point: ghost hint · click a hint mark: select, Shift for more, Tab next · drag the blue markers to another point · Alt-click: remove)', key: 'Shift+H' };
export const HINT_ICON = '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M3 5.5 H17 M3 14.5 H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M10 6.5 V13.5 M8 8.5 L10 6.5 L12 8.5 M8 11.5 L10 13.5 L12 11.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
