// Flyfont – Schriftübersicht: Kategorien links, Glyphen-Raster, Suche
import { app, changed, onChange, curTab, saveSettings, editFont, toast } from './app.js';
import { pathsBounds } from './model.js';
import { tracePath } from './geom.js';
import * as GW from '../engine/fontbuilder.js';

let secs = [], secOf = [];
const headH = 34;
const SEC_ORDER = ['Letter/upper', 'Letter/lower', 'Letter/other', 'Number', 'Punctuation', 'Symbol', 'Mark', 'Separator', 'Other'];
const SEC_LABEL = { 'Letter/upper': 'Uppercase', 'Letter/lower': 'Lowercase', 'Letter/other': 'Other Letters', Number: 'Numbers', Punctuation: 'Punctuation', Symbol: 'Symbols', Mark: 'Marks', Separator: 'Separators', Other: 'Other' };
let scroller, cv, ctx, dpr = 1, W = 0, H = 0, list = [], cols = 1, cell = 84, labelH = 18, anchor = null;

export const CATS = [
  { id: 'all', label: 'All Glyphs' },
  { id: 'Letter', label: 'Letters', sub: [{ id: 'Letter/upper', label: 'Uppercase' }, { id: 'Letter/lower', label: 'Lowercase' }, { id: 'Letter/other', label: 'Other' }] },
  { id: 'Number', label: 'Numbers' },
  { id: 'Punctuation', label: 'Punctuation' },
  { id: 'Symbol', label: 'Symbols' },
  { id: 'Mark', label: 'Marks' },
  { id: 'Separator', label: 'Separators' },
  { id: 'Other', label: 'Other' },
  { id: 'empty', label: 'Empty', group: 'Status' },
  { id: 'noexport', label: 'Not Exported', group: 'Status' },
];
export function catOf(g) {
  const i = GW.glyphInfo(g.name) || {}; let c = i.category || 'Other';
  if (!['Letter', 'Number', 'Punctuation', 'Symbol', 'Mark', 'Separator'].includes(c)) c = 'Other';
  if (c === 'Letter') return 'Letter/' + (i.case === 'upper' ? 'upper' : i.case === 'lower' ? 'lower' : 'other');
  return c;
}
const isEmpty = (g) => Object.values(g.layers).every((L) => !L.paths.length && !L.components.length);
function matches(g, cat) {
  if (cat === 'all') return true; if (cat === 'empty') return isEmpty(g); if (cat === 'noexport') return g.export === false;
  const c = catOf(g); return c === cat || c.startsWith(cat + '/');
}

export function initFontView() {
  scroller = document.getElementById('fontGrid'); cv = document.getElementById('fontCanvas'); ctx = cv.getContext('2d');
  new ResizeObserver(() => resize()).observe(scroller);
  scroller.addEventListener('scroll', () => draw());
  cv.addEventListener('mousedown', onDown); cv.addEventListener('dblclick', onDbl);
  cv.addEventListener('contextmenu', (e) => { e.preventDefault(); const g = at(e); if (g && !app.fontSel.has(g.name)) { app.fontSel = new Set([g.name]); draw(); } window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: e.clientX, y: e.clientY, where: 'font', glyph: g && g.name } })); });
  const search = document.getElementById('fontSearch'); search.addEventListener('input', () => { refresh(); });
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape') { search.value = ''; refresh(); search.blur(); } if (e.key === 'Enter') { search.blur(); if (list[0]) { app.fontSel = new Set([list[0].name]); draw(); } } e.stopPropagation(); });
  const size = document.getElementById('cellSize'); size.value = app.settings.fontCellSize; size.addEventListener('input', () => { app.settings.fontCellSize = +size.value; saveSettings(); resize(); });
  onChange((w) => { if (curTab().type === 'font') refresh(); });
  renderCats();
}
export function refresh() { renderCats(); computeList(); resize(); }
function computeList() {
  const q = (document.getElementById('fontSearch').value || '').trim().toLowerCase();
  const cat = app.settings.category;
  list = app.font.glyphs.filter((g) => matches(g, cat) && (!q || g.name.toLowerCase().includes(q) || (g.unicode != null && (String.fromCodePoint(g.unicode) === q || g.unicode.toString(16).padStart(4, '0') === q.replace(/^u\+/, '')))));
  // Abschnitte mit Überschrift (Großbuchstaben, Kleinbuchstaben, Ziffern …), Reihenfolge innerhalb bleibt
  const ci = new Map(); list.forEach((g) => ci.set(g, SEC_ORDER.indexOf(catOf(g))));
  list = list.map((g, i) => [g, i]).sort((a, b) => ci.get(a[0]) - ci.get(b[0]) || a[1] - b[1]).map((x) => x[0]);
  secs = []; for (let i = 0; i < list.length; i++) { const c = catOf(list[i]); if (!secs.length || secs[secs.length - 1].cat !== c) secs.push({ cat: c, label: SEC_LABEL[c] || c, start: i, end: i + 1 }); else secs[secs.length - 1].end = i + 1; }
  layoutSecs();
  document.getElementById('fontCount').textContent = list.length + (list.length === app.font.glyphs.length ? ' glyphs' : ' of ' + app.font.glyphs.length + ' glyphs') + (app.fontSel.size > 1 ? ' · ' + app.fontSel.size + ' selected' : '');
}
function renderCats() {
  const box = document.getElementById('fontCats'); const counts = {}; const all = app.font.glyphs;
  const count = (id) => (counts[id] ??= all.filter((g) => matches(g, id)).length);
  let html = '', grp = '';
  const row = (c, lvl) => { const n = count(c.id); if (!n && c.id !== 'all' && lvl === 0 && !c.sub) return ''; return '<button class="cat' + (lvl ? ' sub' : '') + (app.settings.category === c.id ? ' on' : '') + '" data-cat="' + c.id + '"><span>' + c.label + '</span><b>' + n + '</b></button>'; };
  for (const c of CATS) {
    if (c.group && c.group !== grp) { grp = c.group; html += '<div class="catHead">' + grp + '</div>'; }
    if (!c.group && !grp && c.id === 'all') html += '<div class="catHead">Categories</div>';
    html += row(c, 0); if (c.sub) for (const s of c.sub) if (count(s.id)) html += row(s, 1);
  }
  box.innerHTML = html;
  box.onclick = (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; app.settings.category = b.dataset.cat; saveSettings(); scroller.scrollTop = 0; refresh(); };
}

function layoutSecs() {
  let y = pad; secOf = new Array(list.length);
  secs.forEach((S, k) => { S.y = y; S.yi = y + headH; const rows = Math.ceil((S.end - S.start) / cols); S.y1 = S.yi + rows * (cell + labelH) + 10; y = S.y1; for (let i = S.start; i < S.end; i++) secOf[i] = k; });
  const sp = document.getElementById('fontSpacer'); if (sp) sp.style.height = (y + 24) + 'px';
}
function resize() {
  if (!scroller || !scroller.clientWidth) return;
  dpr = window.devicePixelRatio || 1; W = scroller.clientWidth; H = scroller.clientHeight;
  cell = app.settings.fontCellSize; cols = Math.max(1, Math.floor((W - 16) / cell));
  if (!list.length && app.font.glyphs.length) computeList();
  layoutSecs();
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  draw();
}
const pad = 8;
function cellRect(idx) { const S = secs[secOf[idx]]; const j = idx - S.start; const r = Math.floor(j / cols), c = j % cols; const cw = (W - pad * 2) / cols; return { x: pad + c * cw, y: S.yi + r * (cell + labelH) - scroller.scrollTop, w: cw, h: cell + labelH }; }
export function draw() {
  if (!ctx || curTab().type !== 'font') return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const p = app.font.project; const asc = p.ascender, desc = p.descender, upm = asc - desc;
  const m = app.master;
  const top = scroller.scrollTop, bot = top + H;
  const vis = []; for (const S of secs) { if (S.y1 < top || S.y > bot) continue; const r0 = Math.max(0, Math.floor((top - S.yi) / (cell + labelH))), r1 = Math.ceil((bot - S.yi) / (cell + labelH)) + 1; for (let k = S.start + r0 * cols; k < Math.min(S.end, S.start + r1 * cols); k++) vis.push(k); }
  for (const k of vis) {
    const g = list[k]; const r = cellRect(k); const sel = app.fontSel.has(g.name);
    ctx.fillStyle = sel ? '#e3ecfb' : '#fff'; ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    ctx.strokeStyle = sel ? '#2f6fdf' : '#e7e4dd'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(r.x) + 0.5, Math.round(r.y) + 0.5, Math.round(r.w) - 1, r.h - 1);
    // Glyphe
    const L = g.layers[m]; const paths = app.font.flatPaths(g.name, m);
    const s = (cell - 14) / upm; const w = (L ? L.width : 600) * s; const ox = r.x + (r.w - w) / 2, oy = r.y + 7 + asc * s;
    if (paths.length) {
      ctx.beginPath(); for (const Pp of paths) tracePath(ctx, Pp, (q) => [ox + q[0] * s, oy - q[1] * s]); ctx.fillStyle = g.export === false ? '#9a978f' : '#17171a'; ctx.fill('nonzero');
    } else if (g.unicode != null) { // Platzhalter wie ein Schatten
      ctx.fillStyle = '#d7d3ca'; ctx.font = Math.round(cell * 0.55) + 'px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      try { ctx.fillText(String.fromCodePoint(g.unicode), r.x + r.w / 2, oy); } catch (e) { /* */ }
    }
    // Name
    ctx.fillStyle = sel ? '#1f4fa8' : '#5f5c55'; ctx.font = '11px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let nm = g.name; const maxW = r.w - 8; while (ctx.measureText(nm).width > maxW && nm.length > 2) nm = nm.slice(0, -2) + '…';
    ctx.fillText(nm, r.x + r.w / 2, r.y + cell + labelH / 2 - 2);
    ctx.strokeStyle = sel ? '#bcd0f3' : '#efede8'; ctx.beginPath(); ctx.moveTo(r.x + 1, Math.round(r.y + cell) + 0.5); ctx.lineTo(r.x + r.w - 1, Math.round(r.y + cell) + 0.5); ctx.stroke();
  }
  // Überschriften (die aktuelle bleibt oben stehen)
  for (const S of secs) { if (S.y1 < top || S.y > bot) continue; let hy = S.y - top; const sticky = hy < 0; if (sticky) hy = Math.min(0, S.y1 - top - headH);
    if (sticky || hy < H) { ctx.fillStyle = 'rgba(247,246,243,0.96)'; ctx.fillRect(0, hy, W, headH);
      ctx.fillStyle = '#2b2a27'; ctx.font = '600 13px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(S.label, pad + 4, hy + headH / 2 + 1);
      const lw = ctx.measureText(S.label).width; ctx.fillStyle = '#8a867c'; ctx.font = '12px system-ui, "Segoe UI", sans-serif'; ctx.fillText(String(S.end - S.start), pad + 12 + lw, hy + headH / 2 + 1);
      ctx.strokeStyle = '#e2dfd8'; ctx.beginPath(); ctx.moveTo(pad, Math.round(hy + headH - 6) + 0.5); ctx.lineTo(W - pad, Math.round(hy + headH - 6) + 0.5); ctx.stroke(); } }
  if (!list.length) { ctx.fillStyle = '#8a867c'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('No glyphs found.', W / 2, 60); }
}
function at(e) { const r = cv.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top + scroller.scrollTop; const S = secs.find((S) => y >= S.yi && y < S.y1); if (!S) return null; const cw = (W - pad * 2) / cols; const c = Math.floor((x - pad) / cw), row = Math.floor((y - S.yi) / (cell + labelH)); if (c < 0 || c >= cols || row < 0) return null; const i = S.start + row * cols + c; return i < S.end ? list[i] : null; }
function onDown(e) {
  const g = at(e); if (!g) { if (!e.shiftKey && !e.ctrlKey) { app.fontSel.clear(); computeList(); draw(); } return; }
  if (e.shiftKey && anchor != null) { const a = list.findIndex((x) => x.name === anchor), b = list.indexOf(g); const [lo, hi] = a < b ? [a, b] : [b, a]; if (!e.ctrlKey) app.fontSel.clear(); for (let k = lo; k <= hi; k++) app.fontSel.add(list[k].name); }
  else if (e.ctrlKey || e.metaKey) { if (app.fontSel.has(g.name)) app.fontSel.delete(g.name); else app.fontSel.add(g.name); anchor = g.name; }
  else if (!(e.button === 2 && app.fontSel.has(g.name))) { app.fontSel = new Set([g.name]); anchor = g.name; }
  computeList(); draw(); window.dispatchEvent(new CustomEvent('ff-fontsel'));
}
function onDbl(e) { const g = at(e); if (!g) return; openSelected(e.ctrlKey || e.metaKey); }
export function openSelected(newTab) { const names = list.filter((g) => app.fontSel.has(g.name)).map((g) => g.name); if (names.length) window.dispatchEvent(new CustomEvent('ff-open', { detail: { names, newTab } })); }
export function fontKey(e) {
  if (!list.length) return false;
  const cur = list.findIndex((g) => g.name === anchor); const go = (d) => { let i = cur < 0 ? 0 : Math.max(0, Math.min(list.length - 1, cur + d)); const g = list[i]; if (e.shiftKey) app.fontSel.add(g.name); else app.fontSel = new Set([g.name]); anchor = g.name; scrollTo(i); computeList(); draw(); window.dispatchEvent(new CustomEvent('ff-fontsel')); };
  if (e.key === 'ArrowRight') { go(1); return true; } if (e.key === 'ArrowLeft') { go(-1); return true; }
  // hoch/runter: nächste Zeile in derselben Spalte, auch über Überschriften hinweg
  const vert = (dir) => { if (cur < 0) return go(0); const R = cellRect(cur); let best = -1, by = null, bd = 1e9;
    for (let i = cur + dir; i >= 0 && i < list.length; i += dir) { const r = cellRect(i); if (r.y === R.y) continue; if (by == null) by = r.y; if (r.y !== by) break; const d = Math.abs(r.x - R.x); if (d < bd) { bd = d; best = i; } }
    if (best >= 0) go(best - cur); };
  if (e.key === 'ArrowDown') { vert(1); return true; } if (e.key === 'ArrowUp') { vert(-1); return true; }
  if (e.key === 'Enter') { openSelected(e.ctrlKey); return true; }
  // Tippen springt zum Zeichen (wie in Glyphs)
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) { const n = app.font.glyphForChar(e.key); const i = list.findIndex((g) => g.name === n); if (i >= 0) { app.fontSel = new Set([n]); anchor = n; scrollTo(i); computeList(); draw(); window.dispatchEvent(new CustomEvent('ff-fontsel')); } return true; }
  return false;
}
function scrollTo(i) { const r = cellRect(i); const y = r.y + scroller.scrollTop; if (y - headH < scroller.scrollTop) scroller.scrollTop = y - headH; else if (y + cell + labelH > scroller.scrollTop + H) scroller.scrollTop = y + cell + labelH - H; }
export function visibleNames() { return list.map((g) => g.name); }
export function selectAll() { app.fontSel = new Set(list.map((g) => g.name)); computeList(); draw(); }
