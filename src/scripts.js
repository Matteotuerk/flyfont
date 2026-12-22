// Ductus – Schriftsysteme in der Edit-Ansicht: Rechts-nach-links (Arabisch, Hebräisch …) und arabische
// Positionsformen beim Tippen (beh-ar → beh-ar.init/.medi/.fina, wenn die Glyphen da sind), wie in Glyphs.
// Die Textzeile speichert Glyphennamen; hier werden die Namen der Formen nach jeder Textänderung angepasst.
import { app, curTab, changed, onChange, cmd, saveSettings } from './app.js';
import { glyphInfo } from '../engine/fontbuilder.js';
import { vertKernValue, vertKernEntry } from './model.js';
import { compAnchors } from './compview.js';

const FORMS = ['init', 'medi', 'fina', 'isol'];
const inR = (u, a, b) => u >= a && u <= b;
export const isRTLChar = (u) => u != null && (inR(u, 0x0590, 0x08ff) || inR(u, 0xfb1d, 0xfdff) || inR(u, 0xfe70, 0xfeff) || inR(u, 0x10800, 0x10fff) || inR(u, 0x1e800, 0x1efff));
// Arabische Verbindungsart (vereinfachte Unicode-ArabicShaping-Tabelle): D beidseitig, R nur nach rechts, C verbindend (Tatweel), T durchsichtig (Zeichen), U keine
const R_CHARS = new Set([0x0622, 0x0623, 0x0624, 0x0625, 0x0627, 0x0629, 0x062f, 0x0630, 0x0631, 0x0632, 0x0648, 0x0671, 0x0672, 0x0673, 0x0675, 0x0676, 0x0677, 0x06c0, 0x06c3, 0x06c4, 0x06c5, 0x06c6, 0x06c7, 0x06c8, 0x06c9, 0x06ca, 0x06cb, 0x06cd, 0x06cf, 0x06d2, 0x06d3, 0x06d5, 0x06ee, 0x06ef, 0x0759, 0x075a, 0x075b, 0x076b, 0x076c, 0x0771, 0x0773, 0x0774, 0x0778, 0x0779]);
for (let u = 0x0688; u <= 0x0699; u++) R_CHARS.add(u);
const U_CHARS = new Set([0x0621, 0x0674, 0x06d4, 0x06dd]);
export function joiningType(u) {
  if (u == null) return 'U';
  if (u === 0x0640 || u === 0x200d) return 'C';
  if (inR(u, 0x0610, 0x061a) || inR(u, 0x064b, 0x065f) || u === 0x0670 || inR(u, 0x06d6, 0x06dc) || inR(u, 0x06df, 0x06e4) || inR(u, 0x06e7, 0x06e8) || inR(u, 0x06ea, 0x06ed) || inR(u, 0x08d3, 0x08ff)) return 'T';
  if (R_CHARS.has(u)) return 'R';
  if (U_CHARS.has(u)) return 'U';
  if (inR(u, 0x0620, 0x064a) || inR(u, 0x066e, 0x06d3) || inR(u, 0x06fa, 0x06fc) || u === 0x06ff || inR(u, 0x0750, 0x077f) || inR(u, 0x08a0, 0x08c9)) return 'D';
  return 'U';
}
const baseOf = (n) => { if (!n || n === '\n') return null; const i = n.lastIndexOf('.'); const suf = i > 0 ? n.slice(i + 1) : ''; return FORMS.includes(suf) ? n.slice(0, i) : n; };
function uniOf(n) { const b = baseOf(n); if (!b) return null; const g = app.font.glyph(b); if (g && g.unicode != null) return g.unicode; const inf = glyphInfo(b); return inf && inf.unicode != null ? inf.unicode : null; }

// Formen für eine ganze Textzeile berechnen: liefert neue Namensliste (gleiche Länge)
export function shapeText(text) {
  const T = text.map((n) => (n === '\n' ? 'U' : joiningType(uniOf(n))));
  const out = text.slice();
  const nb = (i, d) => { for (let k = i + d; k >= 0 && k < text.length; k += d) { if (text[k] === '\n') return 'U'; if (T[k] !== 'T') return T[k]; } return 'U'; };
  for (let i = 0; i < text.length; i++) {
    const t = T[i]; if (t !== 'D' && t !== 'R') continue;
    const prev = nb(i, -1), next = nb(i, 1);
    const joinPrev = prev === 'D' || prev === 'C'; const joinNext = t === 'D' && (next === 'D' || next === 'R' || next === 'C');
    const form = joinPrev && joinNext ? 'medi' : joinPrev ? 'fina' : joinNext ? 'init' : 'isol';
    const b = baseOf(text[i]); const want = b + '.' + form;
    out[i] = app.font.glyph(want) ? want : b;
  }
  return out;
}
export const textIsRTL = (text) => text.some((n) => n !== '\n' && isRTLChar(uniOf(n)));

// Nach jeder Änderung: Formen anpassen und Schreibrichtung automatisch setzen (bis man sie selbst umschaltet)
function onText() {
  const t = curTab(); if (!t || t.type !== 'edit' || !app.font || !t.text.length) return;
  if (t.rtlManual !== true) { const r = textIsRTL(t.text); if (!!t.rtl !== r) { t.rtl = r; changed('text'); } }
  if (app.settings.arabicForms === false) return;
  const s = shapeText(t.text); let diff = false; for (let i = 0; i < s.length; i++) if (s[i] !== t.text[i]) { t.text[i] = s[i]; diff = true; }
  if (diff) changed('text');
}

export function registerScripts() {
  registerMarkCloud();
  onChange((what) => { if (what === 'text' || what === 'all' || what === 'tab') onText(); });
  const E = () => curTab() && curTab().type === 'edit';
  cmd('textRTL', 'View', 'Right to Left', '', () => { const t = curTab(); t.rtl = !t.rtl; t.rtlManual = true; changed('text'); }, { enabled: E, checked: () => !!(curTab() && curTab().rtl), syn: 'rtl writing direction arabic hebrew right left schreibrichtung' });
  registerVertical();
  cmd('arabicForms', 'View', 'Contextual Forms while Typing', '', () => { app.settings.arabicForms = app.settings.arabicForms === false; const t = curTab(); if (t && t.type === 'edit' && app.settings.arabicForms === false) for (let i = 0; i < t.text.length; i++) t.text[i] = baseOf(t.text[i]) || t.text[i]; changed('text'); }, { checked: () => app.settings.arabicForms !== false, syn: 'arabic init medi fina positional forms shaping' });
}

// Für die Edit-Ansicht: Zeilen bei RTL spiegeln (Zeile beginnt rechts am Ursprung)
export function mirrorRTL(items) {
  for (const it of items) it.x = -(it.x + it.w);
  items.end = { x: -items.end.x, y: items.end.y }; items.rtl = true; return items;
}

// ---- Mark Cloud (View › Show Mark Cloud): alle Zeichen, die an den Ankern der aktiven Glyphe hängen können ----
// Basisglyphe: Marks mit _anker an jedem Anker; Mark-Glyphe: alle Basisglyphen mit passendem Anker (blass dahinter).
let cloudCache = { key: null, list: [] };
/* BT3-044 (hb Propagate Anchors): Anker einer zusammengesetzten Glyphe wie beim Export – Anker der ersten Komponente, angesetzte
   Akzente reichen ihr eigenes top/bottom … weiter, eigene Anker überschreiben; Parameter „Propagate Anchors“ aus = nur eigene */
export const propagateOff = () => (app.font.project.customParams || []).some((c) => c && c.name === 'Propagate Anchors' && !c.disabled && (c.value === false || c.value === 0 || c.value === '0'));
export function effectiveAnchors(name, master, depth = 0) {
  const L = app.font.layer(name, master); if (!L) return []; const own = L.anchors || []; if (!L.components || !L.components.length || (L.paths && L.paths.length) || propagateOff() || depth > 5) return own;
  const out = []; L.components.forEach((c, i) => { const C = app.font.layer(c.ref, master); if (!C) return;
    const ca = C.components && C.components.length && !(C.paths && C.paths.length) ? compAnchors({ ...c }, master, effectiveAnchors(c.ref, master, depth + 1)) : compAnchors(c, master);
    if (i === 0) { out.push(...ca); return; } if (!ca.some((a) => a.name.startsWith('_'))) return;
    for (const a of ca) { if (a.name.startsWith('_') || /^(entry|exit|caret)/.test(a.name)) continue; const k = out.findIndex((b) => b.name === a.name); if (k >= 0) out[k] = a; else if (ca.some((b) => b.name === '_' + a.name)) out.push(a); } });
  return out.filter((a) => !own.some((b) => b.name === a.name)).concat(own);
}
export function markCloud(name, master) {
  const f = app.font; const L0 = f.layer(name, master); if (!L0) return []; const L = { ...L0, anchors: effectiveAnchors(name, master) }; if (!L.anchors.length) return [];
  const key = name + '|' + master + '|' + f.glyphs.length + '|' + (app.font.version || 0) + '|' + (app.font.rev || 0) + '|' + JSON.stringify(L.anchors);
  if (cloudCache.key === key) return cloudCache.list;
  const out = []; const MAX = 80;
  const mine = L.anchors.filter((a) => a.name && !a.name.startsWith('_')), marksOf = L.anchors.filter((a) => a.name && a.name.startsWith('_'));
  for (const g of f.glyphs) {
    if (out.length >= MAX) break; if (g.name === name) continue; const GL = g.layers[master]; if (!GL || !GL.anchors || !GL.anchors.length) continue;
    for (const a of mine) { const m = GL.anchors.find((x) => x.name === '_' + a.name); if (m) out.push({ name: g.name, dx: a.x - m.x, dy: a.y - m.y, anchor: a.name }); }
    for (const a of marksOf) { const bA = GL.anchors.find((x) => x.name === a.name.slice(1)); if (bA && !GL.anchors.some((x) => x.name === a.name)) out.push({ name: g.name, dx: a.x - bA.x, dy: a.y - bA.y, anchor: a.name, base: true }); }
  }
  cloudCache = { key, list: out }; return out;
}
export function drawMarkCloud(ctx, name, T, tracePath) {
  if (!app.settings.markCloud) return; const list = markCloud(name, app.master); if (!list.length) return;
  ctx.save(); ctx.beginPath();
  for (const c of list) for (const P of app.font.flatPaths(c.name, app.master)) tracePath(ctx, { closed: P.closed, pts: P.pts.map((q) => ({ a: [q.a[0] + c.dx, q.a[1] + c.dy], l: [q.l[0] + c.dx, q.l[1] + c.dy], r: [q.r[0] + c.dx, q.r[1] + c.dy] })) }, T);
  ctx.fillStyle = 'rgba(47,111,223,0.07)'; ctx.fill('nonzero'); ctx.strokeStyle = 'rgba(47,111,223,0.28)'; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore();
}
export function registerMarkCloud() {
  cmd('showMarkCloud', 'View', 'Show Mark Cloud', '', () => { app.settings.markCloud = !app.settings.markCloud; saveSettings(); changed('view'); }, { checked: () => !!app.settings.markCloud, syn: 'mark cloud anchors marks diacritics arabic accents preview' });
}

// ---- CJK-Raster (Parameter „CJK Grid“ / „CJK Guide“, Font oder Master): Geviert-Box mit Teilung in der Edit-Ansicht ----
export function cpOf(name) {
  const p = app.font.project; const M = (p.masters || []).find((m) => m.name === app.master);
  const fromList = (l) => { const x = (l || []).find((c) => c && c.name === name && !c.disabled); return x ? +x.value : undefined; };
  const mv = M && (fromList(M.customParams) ?? fromList(M.raw && M.raw.customParameters)); return mv !== undefined ? mv : fromList(p.customParams);
}
/* „CJK Grid Horizontal“/„CJK Grid Vertical“ teilen Spalten und Zeilen getrennt; „Design Grid“ wirkt wie CJK Grid */
const cl = (v) => (v > 0 ? Math.min(64, Math.round(v)) : 0);
export function cjkGridOf() { const n = cpOf('CJK Grid') ?? cpOf('Design Grid'), g = cpOf('CJK Guide'), h = cpOf('CJK Grid Horizontal'), v = cpOf('CJK Grid Vertical');
  const nx = cl(h > 0 ? h : n), ny = cl(v > 0 ? v : n); return nx || ny || g > 0 ? { n: cl(n), nx, ny, guide: g > 0 ? g : 0 } : null; }
export function drawCJKGrid(ctx, width, T) {
  const c = cjkGridOf(); if (!c) return; const p = app.font.project; const upm = +p.unitsPerEm || 1000;
  const M = (p.masters || []).find((m) => m.name === app.master) || {}; const desc = M.descender != null ? +M.descender : +p.descender || -Math.round(upm * 0.12);
  const x0 = (width - upm) / 2, y0 = desc; const A = T([x0, y0 + upm]), B = T([x0 + upm, y0]);
  ctx.save(); ctx.strokeStyle = 'rgba(47,111,223,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(A[0], A[1], B[0] - A[0], B[1] - A[1]);
  if (c.nx > 1 || c.ny > 1) { ctx.beginPath(); ctx.strokeStyle = 'rgba(47,111,223,0.18)'; for (let k = 1; k < c.nx; k++) { const fx = A[0] + (B[0] - A[0]) * k / c.nx; ctx.moveTo(fx, A[1]); ctx.lineTo(fx, B[1]); } for (let k = 1; k < c.ny; k++) { const fy = A[1] + (B[1] - A[1]) * k / c.ny; ctx.moveTo(A[0], fy); ctx.lineTo(B[0], fy); } ctx.stroke(); }
  if (c.guide) { const s = (100 - Math.min(100, c.guide)) / 200; const gx = (B[0] - A[0]) * s, gy = (B[1] - A[1]) * s; ctx.setLineDash([4, 3]); ctx.strokeStyle = 'rgba(47,111,223,0.5)'; ctx.strokeRect(A[0] + gx, A[1] + gy, B[0] - A[0] - 2 * gx, B[1] - A[1] - 2 * gy); }
  ctx.restore();
}

// ---- Devanagari: Schulterhöhe (Master-Parameter „shoulderHeight“) als Metriklinie ----
export function drawShoulder(ctx, width, T) {
  const v = cpOf('shoulderHeight'); if (!(v > 0)) return; const A = T([-60, v]), B = T([width + 60, v]);
  ctx.save(); ctx.strokeStyle = 'rgba(214,137,16,0.75)'; ctx.setLineDash([5, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(A[0], Math.round(A[1]) + 0.5); ctx.lineTo(B[0], Math.round(B[1]) + 0.5); ctx.stroke();
  ctx.setLineDash([]); ctx.fillStyle = 'rgba(160,100,10,0.9)'; ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'bottom'; ctx.fillText('Shoulder ' + v, B[0] + 4, A[1] - 2); ctx.restore();
}
if (typeof window !== 'undefined') window.__ffCJK = { cjkGridOf }; if (typeof window !== 'undefined') window.__ffAnch = { effectiveAnchors, markCloud };

// ---- Vertical writing (View › Vertical, handbook A255): glyphs top to bottom, columns from right to left ----
// Vertical advance = layer vertWidth (default ascender − descender), vertOrigin moves the glyph down from the ascender.
export function vertMetrics(name, master) {
  const p = app.font.project; const L = name && app.font.layer(name, master); const dflt = p.ascender - p.descender;
  return { adv: L && L.vertWidth != null && L.vertWidth !== '' ? +L.vertWidth : dflt, vo: L && L.vertOrigin != null && L.vertOrigin !== '' ? +L.vertOrigin : 0 };
}
export function vertLayout(items, masterOf) {
  const p = app.font.project; const upm = +p.unitsPerEm || 1000; const colW = upm * 1.25; let col = 0, T = p.ascender, prevV = null;
  for (const it of items) {
    if (it.nl) { it.x = col; it.y = T - p.ascender; it.top = T; it.col = col; col -= colW; T = p.ascender; prevV = null; continue; }
    const m = vertMetrics(it.missing ? null : it.name, masterOf ? masterOf(it) : app.master);
    const vk = prevV && !it.missing ? vertKernValue(app.font, prevV, it.name, masterOf ? masterOf(it) : app.master) : 0; T -= vk; /* senkrechtes Kerning: negativ = enger (wie waagrecht) */
    it.kern = vk; it.col = col; it.top = T; it.x = col + (upm - it.w) / 2; it.y = T - p.ascender + m.vo; T -= m.adv; prevV = it.missing ? null : it.name;
  }
  items.end = { x: col, y: T - p.ascender, top: T, col }; items.vertical = true; return items;
}
// Caret in vertical text: a horizontal bar at the top of the glyph box (end: below the last glyph)
export function vertCaret(items, i) { const it = items.find((x) => x.i === i); const upm = +app.font.project.unitsPerEm || 1000; const c = it || items.end; return { col: c.col, top: c.top, x0: c.col, x1: c.col + upm }; }
// Text tool click in vertical text: nearest column, then nearest gap between glyph boxes
export function vertCaretIndex(items, w, textLen) {
  const upm = +app.font.project.unitsPerEm || 1000; const cols = new Map();
  for (const it of items) { if (!cols.has(it.col)) cols.set(it.col, []); cols.get(it.col).push(it); }
  let bc = null, bd = Infinity; for (const c of cols.keys()) { const d = Math.abs(w[0] - (c + upm / 2)); if (d < bd) { bd = d; bc = c; } }
  const row = cols.get(bc) || []; if (!row.length) return textLen;
  let best = textLen, b2 = Infinity;
  for (const it of row) { const cands = it.nl ? [[it.top, it.i]] : [[it.top, it.i], [it.top - vertMetrics(it.missing ? null : it.name, app.master).adv, it.i + 1]]; for (const [y, idx] of cands) { const d = Math.abs(w[1] - y); if (d < b2) { b2 = d; best = idx; } } }
  return best;
}
export function registerVertical() {
  const E = () => curTab() && curTab().type === 'edit';
  cmd('textVertical', 'View', 'Vertical (Top to Bottom)', '', () => setDir(curTab().vertical ? 'ltr' : 'ttb'), { enabled: E, checked: () => !!(curTab() && curTab().vertical), syn: 'vertical writing top bottom cjk tategaki direction schreibrichtung senkrecht' });
  // three direction buttons at the bottom right of the Edit view (like Glyphs): left to right, right to left, top to bottom
  const bar = document.querySelector('#editView .bottombar'); const fit = bar && bar.querySelector('[data-cmd="zoomFit"]'); if (!bar || !fit) return;
  const ic = (d) => '<svg width="14" height="12" viewBox="0 0 14 12">' + d + '</svg>';
  const seg = document.createElement('div'); seg.className = 'seg dirSeg'; seg.id = 'dirSeg';
  seg.innerHTML = [['ltr', 'Left to Right', ic('<path d="M1 3h9M1 6h12M1 9h7" stroke="currentColor" stroke-width="1.4"/>')], ['rtl', 'Right to Left', ic('<path d="M4 3h9M1 6h12M6 9h7" stroke="currentColor" stroke-width="1.4"/>')], ['ttb', 'Top to Bottom (vertical)', ic('<path d="M4 1v10M7 1v10M10 1v7" stroke="currentColor" stroke-width="1.4"/>')]]
    .map(([d, t, i]) => '<button data-dir="' + d + '" title="' + t + '">' + i + '</button>').join('');
  bar.insertBefore(seg, fit);
  seg.addEventListener('click', (e) => { const b = e.target.closest('[data-dir]'); if (b && E()) setDir(b.dataset.dir); });
  const sync = () => { const t = curTab(); const d = t && t.type === 'edit' ? (t.vertical ? 'ttb' : t.rtl ? 'rtl' : 'ltr') : ''; seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.dir === d)); };
  onChange(sync); sync();
}
function setDir(d) { const t = curTab(); if (!t || t.type !== 'edit') return; const wasV = !!t.vertical; t.vertical = d === 'ttb'; if (d !== 'ttb') { t.rtl = d === 'rtl'; t.rtlManual = true; } if (wasV !== t.vertical) t.view = null; changed('text'); }
