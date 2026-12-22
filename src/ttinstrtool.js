// Ductus – TrueType-Instructor-Werkzeug (Umschalt+I), Bedienung wie der TT-Instructor in Glyphs:
// Punkte anklicken/aufziehen, dann Taste: A = Snap (Align), S = Stem, F = Shift, G = Interpolate, E = Delta.
// X wechselt die Richtung (vertikal = y ↔ horizontal = x); Hints der anderen Richtung sind blass und nicht wählbar.
// Klick auf ein Abzeichen wählt den Hint (Entf löscht ihn); . / + und , / - ändern die Pixelgröße.
// Hints wirken in der Reihenfolge, in der sie gesetzt wurden (danach IUP), wie in Glyphs.
import { app, activeLayer, activeGlyphName, editLayer, changed, onChange, toast, saveSettings, hooks, cmd, cmdById, curTab, editFont, runCmd } from './app.js';
import { EXTRA_TOOLS, toolHooks } from './tools.js';
import { ttUI, TT_COL, addTT, addInterpolate, addDelta, addDeltaDirect, ttPaths, ttPt } from './ttinstruct.js';
import { evApi, textRange } from './editview.js';
import { ttContext, zoneFor } from './ttzones.js';

const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const S = () => (app.settings.ttView = Object.assign({ on: false, ppem: 16, mode: 'gray' }, app.settings.ttView || {}));
export const ttDir = () => S().dir !== 'x'; // true = vertikal (y-Richtung), Standard wie Glyphs
export const ttToolOn = () => app.tool === 'ttinstr';
let B = null; // Auswahlrahmen
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
const key = (r, L = activeLayer()) => (L && r[0] >= L.paths.length ? 'tn:' : 'n:') + r[0] + ':' + r[1]; /* Punkte von Komponenten: tn: */
function nearNode(L, p, tol) {
  let best = null, bd = tol;
  ttPaths(L).forEach((P, ci) => P.pts.forEach((q, i) => { const d = Math.hypot(q.a[0] - p[0], q.a[1] - p[1]); if (d <= bd) { bd = d; best = [ci, i]; } }));
  return best;
}
function badgeAt(p) {
  const it = evApi.activeItem(); if (!it) return -1; const [x, y] = evApi.toScreen(p, it);
  for (let i = ttUI.badges.length - 1; i >= 0; i--) { const b = ttUI.badges[i]; if (x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return b.k; }
  return -1;
}
function down(e, p, s) {
  const L = activeLayer(); if (!L) return;
  const k = badgeAt(p); if (k >= 0) { /* Umschalt-Klick: mehrere Anweisungen (Make Triple Hint); Ziehen: Anweisung an einen anderen Punkt setzen (FT3-156/159) */
    if (e.shiftKey) { if (ttUI.sel != null) ttUI.multi.add(ttUI.sel); if (ttUI.multi.has(k)) ttUI.multi.delete(k); else ttUI.multi.add(k); ttUI.sel = k; } else { ttUI.multi.clear(); ttUI.sel = k; ttUI.drag = { k, p0: p, to: null, s }; }
    app.sel.clear(); B = null; changed('view'); return; }
  { /* Handbuch F66 „Click and drag to reposition instructions“: auch das Ziel (bzw. der Interpolate-Punkt) der gewählten Anweisung lässt sich auf einen anderen Knoten ziehen */
    const h = ttUI.sel != null && L.hints && L.hints[ttUI.sel]; const n0 = h && h.tt && nearNode(L, p, 8 / s);
    if (n0 && !e.shiftKey) { const f = h.t && h.t[0] === n0[0] && h.t[1] === n0[1] ? 't' : h.p && h.p[0] === n0[0] && h.p[1] === n0[1] ? 'p' : null; if (f) { ttUI.drag = { k: ttUI.sel, f, p0: p, to: null, s }; app.sel.clear(); B = null; changed('view'); return; } } }
  ttUI.sel = null; ttUI.multi.clear(); const n = nearNode(L, p, 8 / s);
  if (n) { const id = key(n, L); if (e.shiftKey) { if (app.sel.has(id)) app.sel.delete(id); else app.sel.add(id); } else if (!app.sel.has(id)) { app.sel.clear(); app.sel.add(id); } B = null; changed('sel'); return; }
  if (!e.shiftKey) app.sel.clear(); B = { a: p, b: p, add: e.shiftKey, base: new Set(app.sel) }; changed('sel');
}
function move(e, p) {
  if (ttUI.drag) { const L = activeLayer(); const d = ttUI.drag; if (L && Math.hypot(p[0] - d.p0[0], p[1] - d.p0[1]) > 3 / d.s) { d.to = nearNode(L, p, 10 / d.s); d.moved = true; changed('view'); } return true; }
  if (!B) return false; B.b = p; const L = activeLayer(); if (!L) return true;
  const x0 = Math.min(B.a[0], p[0]), x1 = Math.max(B.a[0], p[0]), y0 = Math.min(B.a[1], p[1]), y1 = Math.max(B.a[1], p[1]);
  app.sel = new Set(B.base); ttPaths(L).forEach((P, ci) => P.pts.forEach((q, i) => { if (q.a[0] >= x0 && q.a[0] <= x1 && q.a[1] >= y0 && q.a[1] <= y1) app.sel.add(key([ci, i], L)); }));
  changed('sel'); return true;
}
function up() {
  if (ttUI.drag) { const d = ttUI.drag; ttUI.drag = null; const L = activeLayer(); const h = L && L.hints && L.hints[d.k];
    if (d.moved && d.to && h && h.tt) { const n = d.to.slice(0, 2); const f = d.f || 'o'; const same = (r) => r && r[0] === n[0] && r[1] === n[1]; const clash = ['o', 't', 'p'].some((g) => g !== f && same(h[g]));
      if (!clash && !same(h[f])) editLayer('Move TrueType Instruction', (L2) => { const x = L2.hints[d.k]; if (x) x[f] = n; }); }
    changed('view'); return true; }
  if (!B) return false; B = null; changed('view'); return true; }
function draw(ctx, T) {
  { const L = activeLayer(); if (L && (L.components || []).length) { const TP = ttPaths(L); ctx.save(); /* Punkte der Komponenten: wählbar wie eigene Knoten */
    for (let ci = L.paths.length; ci < TP.length; ci++) TP[ci].pts.forEach((q, i) => { const A = T(q.a); const on = app.sel.has('tn:' + ci + ':' + i); ctx.beginPath(); ctx.arc(A[0], A[1], on ? 4 : 3, 0, 7); ctx.fillStyle = on ? '#2f6fdf' : '#ffffff'; ctx.strokeStyle = on ? '#2f6fdf' : '#8a94a6'; ctx.lineWidth = 1; ctx.fill(); ctx.stroke(); });
    ctx.restore(); } }
  if (!B) return; const a = T(B.a), b = T(B.b); ctx.save(); ctx.strokeStyle = 'rgba(47,111,223,0.8)'; ctx.fillStyle = 'rgba(47,111,223,0.08)'; ctx.setLineDash([3, 3]);
  ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.strokeRect(Math.min(a[0], b[0]) + 0.5, Math.min(a[1], b[1]) + 0.5, Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.restore();
}

// ---- Befehle ----
const selPts = () => { const out = []; for (const k of app.sel) { const s = k.split(':'); if (s[0] === 'n' || s[0] === 'tn') out.push([+s[1], +s[2]]); } return out; };
// Punkte, die in dieser Richtung schon von einem Hint berührt sind (Ausgangspunkte für Shift)
function touched(L, dir) {
  const t = []; for (const h of L.hints || []) { if (!h.tt || !!h.h !== dir) continue; for (const r of [h.o, h.t, h.p]) if (r && h.tt !== 'delta') t.push(r); }
  return t;
}
function addShift(dir) {
  const L = activeLayer(); if (!L) return; const sn = selPts(); if (sn.length < 2) return toast('Select a hinted point and the points that should move with it.', 'warn', 3000);
  const T = touched(L, dir); const o = sn.find((r) => T.some((x) => same(x, r)));
  if (!o) return toast('Shift needs one point that already has a ' + (dir ? 'vertical' : 'horizontal') + ' hint (the origin).', 'warn', 3500);
  const targets = sn.filter((r) => !same(r, o));
  editLayer('Add TrueType Shift', (L2) => { L2.hints = L2.hints || []; for (const t of targets) if (!L2.hints.some((h) => h.tt === 'shift' && !!h.h === dir && same(h.t, t))) L2.hints.push({ tt: 'shift', h: dir, o: o.slice(0, 2), t: t.slice(0, 2) }); });
}
function addStems(dir) {
  const sn = selPts(); if (sn.length >= 2) return addTT('stem', dir); /* mehr als zwei Punkte: paarweise mehrere Stämme */
  toast('Select two points for a stem (the first one is the origin), or several pairs at once.', 'warn', 3500);
}
function removeSel() {
  if (ttUI.sel == null) return false; const ks = new Set([ttUI.sel, ...ttUI.multi]); ttUI.sel = null; ttUI.multi.clear();
  editLayer(ks.size > 1 ? 'Remove TrueType Hints' : 'Remove TrueType Hint', (L) => { if (L.hints) L.hints = L.hints.filter((h, j) => !(ks.has(j) && h.tt)); if (L.hints && !L.hints.length) delete L.hints; }); return true;
}
function reverseSel() {
  const L = activeLayer(); const k = ttUI.sel; if (!L || k == null || !L.hints[k] || L.hints[k].tt !== 'stem') return;
  editLayer('Reverse TrueType Stem', (L2) => { const h = L2.hints[k]; [h.o, h.t] = [h.t, h.o]; });
}
function setDir(d) { S().dir = d ? 'y' : 'x'; ttUI.sel = null; saveSettings(); changed('view'); }
function ppem(d) { const s = S(); s.ppem = Math.max(6, Math.min(200, (s.ppem || 16) + d)); saveSettings(); changed('view'); }

// Autohint (wie Glyphs: nur Snap + Stem): Punkte in Zonen bekommen Snap, die gegenüberliegende Kante (andere Laufrichtung) einen Stem
function flatNodes(L, dir) {
  const c = dir ? 1 : 0, o = 1 - c, out = [];
  ttPaths(L).forEach((P, ci) => { const n = P.pts.length; P.pts.forEach((q, i) => {
    const pv = P.pts[(i - 1 + n) % n], nx = P.pts[(i + 1) % n]; const flat = (a, b) => Math.abs(a[c] - b[c]) < 0.5 && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.5;
    const ln = (a, b) => Math.hypot(a.r[0] - a.a[0], a.r[1] - a.a[1]) < 0.01 && Math.hypot(b.l[0] - b.a[0], b.l[1] - b.a[1]) < 0.01;
    const outF = flat(q.a, q.r) || ((P.closed || i < n - 1) && ln(q, nx) && flat(q.a, nx.a)), inF = flat(q.a, q.l) || ((P.closed || i > 0) && ln(pv, q) && flat(q.a, pv.a));
    if (!outF && !inF) return; const t = outF ? (Math.hypot(q.r[0] - q.a[0], q.r[1] - q.a[1]) > 0.5 ? q.r[o] - q.a[o] : nx.a[o] - q.a[o]) : (Math.hypot(q.l[0] - q.a[0], q.l[1] - q.a[1]) > 0.5 ? q.a[o] - q.l[o] : q.a[o] - pv.a[o]);
    out.push({ r: [ci, i], v: q.a[c], o: q.a[o], t: Math.sign(t) }); }); });
  return out;
}
function autohint() {
  const L = activeLayer(); if (!L) return; const dir = ttDir(); const r = autoHints(L, dir); if (!r) return toast('No flat edges found for ' + (dir ? 'vertical' : 'horizontal') + ' hints.', 'info', 2500);
  editLayer('TrueType Autohint', (L2) => { L2.hints = r.keep.concat(r.add); if (!L2.hints.length) delete L2.hints; });
  toast(r.add.length + ' ' + (dir ? 'vertical' : 'horizontal') + ' hints added (Snap + Stem).', 'info', 2000);
}
// mehrere Glyphen auf einmal (Auswahl in der Schriftübersicht bzw. die aktive Glyphe), beide Richtungen, aktueller Master
const targets = () => (curTab().type === 'font' || app.fontSel.__ttMany ? [...app.fontSel] : activeGlyphName() ? [activeGlyphName()] : []).filter((n) => app.font.glyph(n));
function autohintMany() {
  const names = targets(); let n = 0, h = 0;
  editFont('TrueType Autohint', (f) => { for (const nm of names) { const L = f.layer(nm, app.master); if (!L || !L.paths.length) continue; let any = false; for (const dir of [true, false]) { const r = autoHints(L, dir); if (!r) continue; L.hints = r.keep.concat(r.add); if (!L.hints.length) delete L.hints; h += r.add.length; any = any || r.add.length > 0; } if (any) n++; } });
  toast(h + ' TrueType hints added in ' + n + ' glyph(s).', 'ok', 2200);
}
/* Handbuch: Autohint im Instructor – bei mehreren gewählten Glyphen im Edit View alle (FT3-166) */
function autohintSel() { const sel = editSelNames(); if (sel.length > 1) { const keep = app.fontSel; app.fontSel = new Set(sel); app.fontSel.__ttMany = true; try { autohintMany(); } finally { app.fontSel = keep; } return; } autohint(); }
function editSelNames() { const t = curTab(); if (!t || t.type !== 'edit') return []; const rg = textRange(t); if (!rg) return []; return [...new Set(t.text.slice(rg[0], rg[1]).filter((x) => x && x !== '\n' && app.font.glyph(x)))]; }
function makeTriple() { const ks = [...new Set([ttUI.sel, ...ttUI.multi])].filter((k) => k != null); editLayer('Make Triple Hint', (L) => { for (const k of ks) { const h = L.hints[k]; if (h && h.tt === 'stem') h.round = ((h.round != null ? h.round & 7 : 4)) | 128; } }); }
function autoHints(L, dir) {
  const p = app.font.project; const F = flatNodes(L, dir); if (!F.length) return null;
  const mi = Math.max(0, (app.font.masters || []).indexOf(app.master)); const m = (p.masters || [])[mi] || {}; const upm = +p.unitsPerEm || 1000; const ov = +p.overshoot || 20;
  const sv = (m.stemValues || p.stemValues || []).map(Number).filter((x) => x > 0).concat([+(m.stemH ?? p.stemH) || 0, +(m.stemV ?? p.stemV) || 0]).filter((x) => x > 0);
  const maxStem = sv.length ? Math.max(...sv) * 1.6 : upm * 0.18, minStem = upm * 0.015;
  const num = (k) => (m[k] != null ? +m[k] : p[k] != null ? +p[k] : null);
  const tops = dir ? [num('xHeight'), num('capHeight'), num('ascender')].filter((v) => v != null) : [], bots = dir ? [0, num('descender')].filter((v) => v != null) : [];
  const inZone = (v) => tops.some((y) => v >= y - 0.5 && v <= y + ov + 5.5) || bots.some((y) => v <= y + 0.5 && v >= y - ov - 5.5);
  const keep = (L.hints || []).filter((h) => !(h.tt && !!h.h === dir && (h.tt === 'anchor' || h.tt === 'stem')));
  const add = []; const used = new Set(); const tag = (r) => r[0] + ':' + r[1];
  // Snap: vertikal Punkte in Zonen (eine je Kontur und Höhe), horizontal der linke Rand jeder Kontur
  const snaps = [];
  if (dir) { for (const f of F) if (inZone(f.v) && !snaps.some((s) => s.r[0] === f.r[0] && Math.abs(s.v - f.v) < 1)) snaps.push(f); }
  else { const byC = new Map(); for (const f of F) { const b = byC.get(f.r[0]); if (!b || f.v < b.v) byC.set(f.r[0], f); } snaps.push(...byC.values()); }
  for (const s of snaps) { add.push({ tt: 'anchor', h: dir, o: s.r.slice() }); used.add(tag(s.r)); }
  // Stem: vom Snap-Punkt zur nächsten Kante mit entgegengesetzter Laufrichtung, quer überlappend
  for (const s of snaps) {
    let best = null, bd = maxStem;
    for (const f of F) { if (used.has(tag(f.r)) || f.t === s.t || !f.t || !s.t) continue; const d = Math.abs(f.v - s.v); if (d < minStem || d > bd) continue; if (Math.abs(f.o - s.o) > Math.max(2 * d, upm * 0.08)) continue; best = f; bd = d; }
    if (best) { add.push({ tt: 'stem', h: dir, o: s.r.slice(), t: best.r.slice(), round: 4 }); used.add(tag(best.r)); }
  }
  return { keep, add };
}

// ---- Info-Feld des gewählten Hints (wie das Info-Feld im Glyphs-Instructor): Rundung, Stamm, Delta ----
const NAMES = { anchor: 'Snap', stem: 'Stem', shift: 'Shift', ip: 'Interpolate', delta: 'Delta' };
const ROUND = [[0, 'Round'], [1, 'Round Up'], [2, 'Round Down'], [4, 'No Rounding'], [3, 'Round only in GDI ClearType']];
/* Symbole der Rundungsknöpfe (eigene Zeichnungen): Linie = Pixelkante, Punkt = Lage danach */
const RIC = { 0: '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 8 H14" stroke="currentColor" stroke-width="1.2"/><circle cx="8" cy="8" r="2.4" fill="currentColor"/></svg>',
  1: '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 4 H14" stroke="currentColor" stroke-width="1.2"/><path d="M8 13 V6 M5.5 8.5 L8 6 L10.5 8.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
  2: '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 12 H14" stroke="currentColor" stroke-width="1.2"/><path d="M8 3 V10 M5.5 7.5 L8 10 L10.5 7.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
  4: '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 8 H14" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2"/><circle cx="8" cy="6" r="2.2" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>',
  3: '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 8 H14" stroke="currentColor" stroke-width="1.2"/><rect x="4" y="5.5" width="2.2" height="5" fill="#d33"/><rect x="6.9" y="5.5" width="2.2" height="5" fill="#2a2"/><rect x="9.8" y="5.5" width="2.2" height="5" fill="#33d"/></svg>' };
export const defRound = (h) => (h.tt === 'shift' || h.tt === 'ip' ? 4 : 0);
function setHint(label, fn) { const k = ttUI.sel; if (k == null) return; editLayer(label, (L) => { const h = L.hints && L.hints[k]; if (h && h.tt) fn(h); }); }
function renderHintBox() {
  const wrap = document.getElementById('editWrap'); if (!wrap) return; let box = document.getElementById('ttHint');
  const L = activeLayer(); const h = ttToolOn() && L && ttUI.sel != null && L.hints ? L.hints[ttUI.sel] : null;
  if (!h || !h.tt || !(curTab() && curTab().type === 'edit')) { if (box) box.hidden = true; return; }
  if (!box) { box = document.createElement('div'); box.id = 'ttHint'; box.className = 'ttHint'; wrap.appendChild(box);
    box.addEventListener('change', (e) => { const t = e.target;
      if (t.id === 'thRound') { const v = +t.value; setHint('TrueType Rounding', (x) => { const tr = (x.round || 0) & 128; const r = v === defRound(x) && !tr ? null : v | tr; if (r == null) delete x.round; else x.round = r; }); }
      if (t.id === 'thZone') { const v = t.value; setHint('TrueType Zone', (x) => { if (v) x.zone = v; else delete x.zone; }); }
      if (t.id === 'thStem') { const v = +t.value; setHint('TrueType Stem', (x) => { if (v === -2) delete x.stem; else x.stem = v; }); } /* −2 Auto, −1 No Stem */
      if (t.id === 'thDelta') { const v = Math.round(+t.value); const pp = S().ppem; setHint('TrueType Delta', (x) => { x.d = x.d || {}; if (v) x.d[pp] = Math.max(-8, Math.min(8, v)) / 8; else delete x.d[pp]; }); } });
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-thr]'); if (!b) return; const v = +b.dataset.thr; setHint('TrueType Rounding', (x) => { const tr = (x.round || 0) & 128; const r = v === defRound(x) && !tr ? null : v | tr; if (r == null) delete x.round; else x.round = r; }); });
    box.addEventListener('keydown', (e) => e.stopPropagation()); }
  const cur = h.round != null ? h.round & 7 : defRound(h);
  let html = '<i style="background:' + (TT_COL[h.tt] || '#8a3fd1') + '"></i><b>' + NAMES[h.tt] + '</b><span>' + (h.h ? 'vertical' : 'horizontal') + (ttUI.multi.size > 1 ? ' · ' + ttUI.multi.size + ' selected' : '') + ((h.round || 0) & 128 ? ' · triple' : '') + '</span>';
  if (h.tt !== 'delta') html += '<span class="thR">' + ROUND.map(([v, l]) => '<button data-thr="' + v + '" class="' + (v === cur ? 'on' : '') + '" title="' + l + '">' + RIC[v] + '</button>').join('') + '</span>';
  const C = ttContext(app.master);
  if (h.tt === 'stem') html += '<select id="thStem" title="Stem width from Font Info › Masters › TrueType Stems"><option value="-2">Auto</option><option value="-1"' + (h.stem === -1 ? ' selected' : '') + '>No Stem</option>' + C.stems.map((d, k) => (!!+d.horizontal === !!h.h ? '<option value="' + k + '"' + (h.stem === k ? ' selected' : '') + '>' + esc(d.name || 'Stem ' + (k + 1)) + ' (' + d.width + ')</option>' : '')).join('') + '</select>';
  if (h.tt === 'anchor' && h.h) { const qa = ttPt(ttPaths(L), h.o); const az = qa && zoneFor(C, { }, qa[1]);
    html += '<select id="thZone" title="Zone"><option value="">Auto' + (az ? ' (' + esc(az.name) + ')' : '') + '</option><option value="-"' + (h.zone === '-' ? ' selected' : '') + '>No Zone</option>' + C.zones.map((z) => '<option' + (h.zone === z.name ? ' selected' : '') + '>' + esc(z.name) + '</option>').join('') + '</select>'; }
  if (h.tt === 'delta') { const pp = S().ppem; html += '<span>' + pp + ' px:</span><input id="thDelta" type="number" step="1" min="-8" max="8" value="' + Math.round(((h.d || {})[pp] || 0) * 8) + '" title="Shift in 1/8 pixel at this size"><span>/8</span>'; }
  const sig = html; if (box.dataset.sig !== sig) { box.dataset.sig = sig; box.innerHTML = html; } box.hidden = false;
}

function onKey(e) {
  /* Glyphs: Autohint = Cmd-Opt-Ctrl-Shift-I. Unter Windows gibt es keinen vierten Modifier: im TT-Werkzeug ist Strg+Alt+Umschalt+I Autohint, sonst Invert Selection */
  if (ttToolOn() && e.ctrlKey && e.altKey && e.shiftKey && (e.key === 'I' || e.key === 'i' || e.code === 'KeyI')) { e.preventDefault(); e.stopPropagation(); autohintSel(); return; }
  if (!ttToolOn() || e.ctrlKey || e.metaKey || e.altKey) return; const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
  if (document.querySelector('.dlg, .modal')) return;
  const k = e.key; const dir = ttDir(); let done = true;
  if (k === 'a' || k === 'A') addTT('anchor', dir);
  else if (k === 's' || k === 'S') addStems(dir);
  else if (k === 'f' || k === 'F') addShift(dir);
  else if (k === 'g' || k === 'G') addInterpolate(dir);
  else if (k === 'e' || k === 'E') { if (!dir) toast('Deltas are vertical only in the Instructor. Press X to switch the direction.', 'info', 3000); else addDeltaDirect(); }
  else if (k === 'x' || k === 'X') setDir(!dir);
  else if (k === '.' || k === '+') ppem(1);
  else if (k === ',' || k === '-') ppem(-1);
  else if ((k === 'Delete' || k === 'Backspace') && ttUI.sel != null) removeSel();
  else if (k === 'Escape' && ttUI.sel != null) { ttUI.sel = null; ttUI.multi.clear(); changed('view'); }
  else done = false;
  if (done) { e.preventDefault(); e.stopImmediatePropagation(); }
}

export function initTTTool() {
  import('./ttwebpreview.js').then((m) => m.initTTWebPreview());
  EXTRA_TOOLS.add('ttinstr'); toolHooks.ttinstr = { down, move, up, draw };
  window.addEventListener('keydown', onKey, true); onChange(() => renderHintBox());
  /* Glyphs 4: TrueType Instructor und HOI teilen sich Taste I und einen Knopf; I wählt HOI (sofern nutzbar) bzw. das zuletzt mit Umschalt+I gewählte, Umschalt+I wechselt (wie Knife/Erase) */
  window.addEventListener('keydown', (e) => { if (e.key !== 'i' && e.key !== 'I') return; if (e.ctrlKey || e.metaKey || e.altKey) return; const ae = document.activeElement; if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
    if (app.tool === 'text' || document.querySelector('.dlg, .modal') || !(curTab() && curTab().type === 'edit')) return; const hasHoi = !!cmdById.get('tool_hoi');
    const hoiOk = hasHoi && app.font.masters.length >= 2; /* Handbuch: I = Higher-Order Interpolation (ab einer Achse und zwei Mastern) */ let k = hoiOk && app.settings.iKind !== 'ttinstr' ? 'hoi' : 'ttinstr'; if (e.shiftKey && hasHoi) { k = app.tool === 'hoi' || (app.tool !== 'ttinstr' && k === 'hoi') ? 'ttinstr' : 'hoi'; app.settings.iKind = k; }
    e.preventDefault(); e.stopImmediatePropagation(); runCmd('tool_' + k); }, true);
  const T = () => ttToolOn() && !!activeGlyphName();
  cmd('ttAutohintGlyphs', 'Path', 'TrueType Autohint Selected Glyphs', '', autohintMany, { enabled: () => targets().length > 0, syn: 'truetype autohint several glyphs instructor alle' });
  cmd('ttAutohint', 'Path', 'TrueType Autohint (Snap + Stem)', '', autohint, { enabled: T, hideDisabled: true, syn: 'truetype instructor autohint' });
  cmd('ttReverseStem', 'Path', 'Reverse TrueType Stem', '', reverseSel, { enabled: () => { const L = activeLayer(); return T() && ttUI.sel != null && L && L.hints && L.hints[ttUI.sel] && L.hints[ttUI.sel].tt === 'stem'; }, hideDisabled: true });
  cmd('ttRemoveHint', 'Path', 'Remove TrueType Hint', '', removeSel, { enabled: () => T() && ttUI.sel != null, hideDisabled: true });
  cmd('ttToggleDir', 'Path', 'Switch TrueType Hint Direction', '', () => setDir(!ttDir()), { enabled: T, hideDisabled: true });
  /* Kontextmenü wie Glyphs (FT3-157/159/164/171/173/174): Anweisungen für die gewählten Punkte, Reverse/Make Triple Hint an Anweisungen,
     Autohint (Snap + Stem), Remove Hints, Show Pixel Preview, Show Point Indexes, Vorschaumaßstab 1×/2×/4× */
  const P = () => T() && selPts().length > 0; const dirN = () => (ttDir() ? 'vertical' : 'horizontal');
  cmd('ttCtxSnap', 'Path', 'Snap Point', 'A', () => addTT('anchor', ttDir()), { enabled: P, hideDisabled: true, syn: 'truetype snap' });
  cmd('ttCtxStem', 'Path', 'Stem', 'S', () => addStems(ttDir()), { enabled: () => P() && selPts().length >= 2, hideDisabled: true, syn: 'truetype stem' });
  cmd('ttCtxShift', 'Path', 'Shift Points', 'F', () => addShift(ttDir()), { enabled: () => P() && selPts().length >= 2, hideDisabled: true, syn: 'truetype shift' });
  cmd('ttCtxIp', 'Path', 'Interpolate', 'G', () => addInterpolate(ttDir()), { enabled: () => P() && selPts().length === 3, hideDisabled: true, syn: 'truetype interpolate' });
  cmd('ttCtxDelta', 'Path', 'Delta', 'E', () => addDeltaDirect(), { enabled: () => P() && ttDir(), hideDisabled: true, syn: 'truetype delta' });
  cmd('ttCtxAutohint', 'Path', 'Autohint', 'Ctrl+Alt+Shift+I', autohintSel, { enabled: T, hideDisabled: true, syn: 'truetype autohint snap stem' });
  cmd('ttTriple', 'Path', 'Make Triple Hint', '', makeTriple, { enabled: () => { const L = activeLayer(); const ks = [...new Set([ttUI.sel, ...ttUI.multi])].filter((k) => k != null); return T() && ks.length === 3 && ks.every((k) => L.hints[k] && L.hints[k].tt === 'stem'); }, hideDisabled: true, syn: 'truetype triple stem' });
  for (const z of [1, 2, 4]) cmd('ttwScale' + z, 'View', z + '×', '', () => { app.settings.ttwScale = z; saveSettings(); changed('view'); }, { checked: () => (app.settings.ttwScale || 1) === z, enabled: T, hideDisabled: true, syn: 'truetype preview scale' });
  hooks.ctx.push((d, ids) => {
    if (d.where === 'font' || !ttToolOn()) return ids; void dirN;
    const rv = cmdById.get('ttReverseStem'); const sel = ttUI.sel != null ? [rv && rv.enabled && rv.enabled() ? { label: 'Reverse', run: reverseSel } : null, 'ttTriple', 'ttRemoveHint', '-'].filter(Boolean) : []; /* Handbuch: „Reverse“ im Kontextmenü der Anweisung */
    const pts = selPts().length ? ['ttCtxSnap', 'ttCtxStem', 'ttCtxShift', 'ttCtxIp', 'ttCtxDelta', '-'] : [];
    return sel.concat(pts, ['ttCtxAutohint', 'removeTTHints', '-', { label: 'Show Pixel Preview', checked: app.settings.ttOutlines !== false, run: () => { app.settings.ttOutlines = app.settings.ttOutlines === false; saveSettings(); changed('view'); } }, 'ttPointIdx', { label: 'Show Preview Address…', run: () => import('./ttwebpreview.js').then((m) => m.showPreviewAddress()) }, '-', 'ttwScale1', 'ttwScale2', 'ttwScale4', '-', 'ttToggleDir', 'ttView'].filter((x) => x === '-' || typeof x === 'object' || cmdById.get(x)));
  });
  window.__ffTT = { ttUI, ttDir, autohint, scr: (q) => evApi.toScreen(q, evApi.activeItem()) };
}
export const TT_TOOL = { id: 'ttinstr', label: 'TrueType Instructor (select points, then A: Snap · S: Stem · F: Shift · G: Interpolate · E: Delta · X: direction · . / , pixel size)', key: 'I' };
export const TT_ICON = '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M3 3.5 H17 M3 8.5 H17 M3 13.5 H17 M5.5 3 V17 M10.5 3 V17 M15.5 3 V17" stroke="currentColor" stroke-width="0.8" opacity="0.55"/><path d="M6.5 15.5 V6.5 H10 M6.5 6.5 H3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="14.5" cy="14.5" r="2.2" fill="currentColor"/></svg>';
