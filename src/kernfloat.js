// Ductus – Window › Kerning wie in Glyphs: kleines schwebendes Fenster neben dem Text, nicht blockierend.
// Suchfeld, Baum nach linker Seite (Gruppen @ fett blau, Glyphen oliv), das Paar am Text-Cursor ist markiert
// und läuft beim Weiterkernen mit. Unten „n Pairs“ und ein Zahnrad-Menü (Tabelle, Clean Up, Compress …).
import { app, onChange, curTab, editFont, toast, saveSettings, changed } from './app.js';
import { nameAt } from './textline.js';
import { findEntry, kernRTL } from './kerning.js';
import { openKerningWindow, cleanUpKerning, compressKerning } from './kernwin.js';
import { dialog, openEdit } from './main.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let el = null, q = '', closedL = new Set(), raf = 0;
let selRows = new Set(), lastRow = null, clip = null; /* Handbuch D43–D45: Mehrfachauswahl, Kopieren/Einfügen zwischen Mastern, Gruppen umbenennen */
const K = () => app.font.project.kerning || (app.font.project.kerning = []);
const val = (k) => +(k.mv && k.mv[app.master] != null ? k.mv[app.master] : k.value) || 0;
// Paar am Cursor: im Text-Werkzeug links/rechts vom Cursor, sonst aktive Glyphe und die nächste
export function cursorPair() {
  const t = curTab(); if (!t || t.type !== 'edit') return null; const c = app.tool === 'text' ? t.cursor ?? 0 : (t.active ?? 0) + 1;
  const a = nameAt(t, c - 1), b = nameAt(t, c); return a && b && a !== '\n' && b !== '\n' ? [a, b] : null;
}
/* Handbuch D37: Suchoptionen – enthält / ist genau / beginnt / endet / enthält nicht, Seite links/rechts, nur Gruppen/Glyphen, nur in der Übersicht gewählte Glyphen */
const kfo = () => Object.assign({ mode: 'contains', side: 'both', kind: 'any', fsel: false }, app.settings.kfOpt || {});
const txtHit = (t, s, mode) => (mode === 'is' ? t === s : mode === 'begins' ? t.startsWith(s) : mode === 'ends' ? t.endsWith(s) : mode === 'not' ? !t.includes(s) : t.includes(s));
function pairMatches(k) {
  const o = kfo(); const sides = o.side === 'left' ? [k.left] : o.side === 'right' ? [k.right] : [k.left, k.right];
  if (o.kind !== 'any' && !sides.some((x) => (x[0] === '@') === (o.kind === 'group'))) return false;
  if (o.fsel && app.fontSel && app.fontSel.size) { const inSel = (x) => (x[0] === '@' ? app.font.glyphs.some((g) => app.fontSel.has(g.name) && (g.leftGroup === x.slice(1) || g.rightGroup === x.slice(1))) : app.fontSel.has(x)); if (!sides.some(inSel)) return false; }
  if (!q) return true; if (o.mode === 'not') return sides.every((x) => !matches(x, 'contains')); return sides.some((x) => matches(x, o.mode));
}
const matches = (side, mode = 'contains') => { if (!q) return true; const s = q.toLowerCase(); if (txtHit(side.toLowerCase(), s, mode) || (side[0] === '@' && txtHit(side.slice(1).toLowerCase(), s.replace(/^@/, ''), mode))) return true; if (mode !== 'contains') return false; if (side[0] === '@') { const g = side.slice(1); return app.font.glyphs.some((x) => (x.leftGroup === g || x.rightGroup === g) && x.name.toLowerCase() === s); } return false; };
const cmpSide = (a, b) => (a[0] === '@') - (b[0] === '@') || (a.replace(/^@/, '') < b.replace(/^@/, '') ? -1 : a.replace(/^@/, '') > b.replace(/^@/, '') ? 1 : 0);

export function isKerningFloatOpen() { return !!el && !el.hidden; }
export function toggleKerningFloat(force) {
  if (!el) build();
  el.hidden = force != null ? !force : !el.hidden; if (!el.hidden) render(true);
}
function build() {
  el = document.createElement('div'); el.id = 'kernFloat'; el.className = 'kfWin'; el.hidden = true; document.body.appendChild(el);
  const P = app.settings.kfPos; if (P) { el.style.left = Math.min(P.x, innerWidth - 120) + 'px'; el.style.top = Math.min(P.y, innerHeight - 80) + 'px'; el.style.right = 'auto'; }
  el.addEventListener('mousedown', (e) => { const h = e.target.closest('.kfHead'); if (!h || e.target.closest('button,input')) return; e.preventDefault(); const r = el.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mv = (ev) => { el.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px'; el.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px'; el.style.right = 'auto'; };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const rr = el.getBoundingClientRect(); app.settings.kfPos = { x: Math.round(rr.left), y: Math.round(rr.top) }; saveSettings(); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up); });
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (!(e.target.tagName === 'INPUT')) { const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 'c') { e.preventDefault(); copyPairs(); return; } if ((e.ctrlKey || e.metaKey) && k === 'v') { e.preventDefault(); pastePairs(); return; } if ((e.ctrlKey || e.metaKey) && k === 'a') { e.preventDefault(); selRows = new Set([...el.querySelectorAll('.kfR')].map((r) => +r.dataset.row)); render(); return; } if (k === 'delete' || k === 'backspace') { e.preventDefault(); deletePairs([...selRows], e.altKey); return; } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); stepPair(e.key === 'ArrowDown' ? 1 : -1, e.shiftKey); return; } } if (e.key === 'Escape') { if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur(); } if (e.key === 'Enter' && e.target.dataset.kv != null) e.target.blur(); });
  el.addEventListener('input', (e) => { if (e.target.id === 'kfQ') { q = e.target.value; const pos = e.target.selectionStart; render(); const n = el.querySelector('#kfQ'); n.focus(); n.setSelectionRange(pos, pos); } });
  el.addEventListener('change', (e) => { const t = e.target; if (t.dataset.kv == null) return; const k = K()[+t.dataset.kv]; if (!k) return; const v = Math.round(+t.value || 0);
    editFont('Kerning', () => { k.mv = k.mv || {}; k.mv[app.master] = v; if (app.master === app.font.masters[0]) k.value = v; }); });
  /* Handbuch „Editing Kerning Pairs“: Doppelklick auf einen Eintrag bearbeitet ihn (vorher nur Anzeige) */
  el.addEventListener('dblclick', (e) => { const t = e.target; if (t.dataset && t.dataset.kv != null) { t.readOnly = false; t.focus(); t.select(); } });
  el.addEventListener('focusout', (e) => { const t = e.target; if (t.dataset && t.dataset.kv != null) t.readOnly = true; });
  el.addEventListener('click', (e) => { const T = e.target;
    if (T.closest('.kfOpt')) { const o = kfo(); const set = (k, v) => { app.settings.kfOpt = { ...kfo(), [k]: v }; saveSettings(); render(); }; const r = T.getBoundingClientRect();
      const it = (lab, k, v) => ({ label: lab, checked: o[k] === v, run: () => set(k, v) });
      window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'kfopt', x: r.left, y: r.bottom, items: [it('Contains', 'mode', 'contains'), it('Is', 'mode', 'is'), it('Begins With', 'mode', 'begins'), it('Ends With', 'mode', 'ends'), it('Does Not Contain', 'mode', 'not'), '-', it('Left or Right Side', 'side', 'both'), it('Left Side', 'side', 'left'), it('Right Side', 'side', 'right'), '-', it('Glyphs and Groups', 'kind', 'any'), it('Groups Only', 'kind', 'group'), it('Glyphs Only', 'kind', 'glyph'), '-', { label: 'Only Glyphs Selected in Font View', checked: o.fsel, run: () => set('fsel', !o.fsel) }] } })); return; }
    { const sb = T.closest('[data-ksort]'); if (sb) { const c = sb.dataset.ksort; const o = app.settings.kfSort || { c: 'left', d: 1 }; app.settings.kfSort = { c, d: o.c === c ? -o.d : 1 }; saveSettings(); render(); return; } }
    if (T.closest('.kfX')) { el.hidden = true; return; }
    const tw = T.closest('[data-tw]'); if (tw) { const l = tw.dataset.tw; if (closedL.has(l)) closedL.delete(l); else closedL.add(l); render(); return; }
    { const x = T.closest('[data-kexc]'); if (x) { deletePairs([+x.dataset.kexc], e.altKey); return; } }
    const d = T.closest('[data-kdel]'); if (d) { deletePairs([+d.dataset.kdel], e.altKey); return; }
    if (T.closest('.kfMinus')) { deletePairs([...selRows], e.altKey); return; }
    const row = T.closest('.kfR'); if (row && !T.closest('button') && !(T.dataset.kv != null && !T.readOnly)) { if (T.dataset.kv != null) T.blur(); const i = +row.dataset.row; const rows = [...el.querySelectorAll('.kfR')].map((r) => +r.dataset.row);
      if (e.ctrlKey || e.metaKey) { if (selRows.has(i)) selRows.delete(i); else selRows.add(i); } else if (e.shiftKey && lastRow != null && rows.includes(lastRow)) { const a = rows.indexOf(lastRow), b = rows.indexOf(i); selRows = new Set(rows.slice(Math.min(a, b), Math.max(a, b) + 1)); } else selRows = new Set([i]);
      lastRow = i; paintSel(); if (!e.ctrlKey && !e.metaKey && !e.shiftKey) showPair(K()[i]); const L = el.querySelector('.kfList'); if (L) L.focus({ preventScroll: true }); return; }
    if (T.closest('.kfGear')) { gearMenu(T.closest('.kfGear')); return; } });
  el.addEventListener('contextmenu', (e) => { const row = e.target.closest('.kfR'); if (!row) return; e.preventDefault(); const k = K()[+row.dataset.row]; if (!k) return;
    const items = [{ label: 'Show Pair', run: () => showPair(k) }, { label: 'Show All Glyphs', disabled: k.left[0] !== '@' && k.right[0] !== '@', run: () => showAllGlyphs(k) }, '-', { label: 'Delete Pair', run: () => deletePairs([+row.dataset.row], false) }, { label: 'Delete Pair in All Masters', run: () => deletePairs([+row.dataset.row], true) }];
    window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'kerning', items, x: e.clientX, y: e.clientY } })); });
  el.addEventListener('dblclick', (e) => { const g = e.target.closest('[data-gname]'); if (g) { e.preventDefault(); renameGroup(g.dataset.gname, g.dataset.gside, +g.dataset.grow); } });
  onChange(() => { if (!el || el.hidden) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render(false)); });
}
function gearMenu(btn) {
  let m = document.getElementById('kfMenu'); if (m) { m.remove(); return; }
  m = document.createElement('div'); m.id = 'kfMenu'; m.className = 'feaPop'; const r = btn.getBoundingClientRect(); m.style.left = Math.max(8, r.right - 200) + 'px'; m.style.top = (r.top - 8 - 8 * 28) + 'px';
  m.innerHTML = '<button data-g="clean">Clean Up</button><button data-g="compress">Compress</button><button data-g="showall"' + (selRows.size ? '' : ' disabled') + '>Show All Glyphs</button><button data-g="copy">Copy Selected Pairs</button><button data-g="paste">Paste Pairs into ' + esc(app.master) + '</button><button data-g="table">Table View…</button>'; /* eigener Eintrag am Menüende */ document.body.appendChild(m);
  m.onmousedown = (e) => { const g = e.target.dataset.g; if (!g) return; e.preventDefault(); m.remove();
    if (g === 'showall') { const ks = [...selRows].map((i) => K()[i]).filter(Boolean); if (ks.length) showAllGlyphs(ks[0]); return; }
    if (g === 'table') openKerningWindow(); else if (g === 'copy') copyPairs(); else if (g === 'paste') pastePairs();
    else if (g === 'expand') { closedL.clear(); render(true); } else if (g === 'collapse') { closedL = new Set(K().map((k) => k.left)); render(true); }
    else if (g === 'clean') { let n = 0; editFont('Clean Up Kerning', () => { const r2 = cleanUpKerning(K(), app.font); app.font.project.kerning = r2.out; n = r2.removed; }); toast(n ? n + ' pair(s) removed.' : 'Nothing to clean up.', 'ok'); }
    else if (g === 'compress') { let c = 0; editFont('Compress Kerning', () => { const r2 = compressKerning(K(), app.font); app.font.project.kerning = r2.out; c = r2.conv; }); toast(c + ' pair(s) turned into group kerning.', 'ok'); } };
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
}
function render(scroll) {
  if (!el || el.hidden) return; if (document.activeElement && el.contains(document.activeElement) && document.activeElement.dataset.kv != null) return; // nicht unter dem Tippen neu zeichnen
  const ae = document.activeElement; const hadF = !!(ae && el.contains(ae) && ae.classList.contains('kfList')); const sc0 = (el.querySelector('.kfList') || {}).scrollTop || 0;
  const all = K(); const pr = cursorPair(); const cur = pr ? findEntry(pr[0], pr[1]) : null;
  const byL = new Map(); const rtlNow = kernRTL(); /* wie Glyphs: das Fenster zeigt die Paare der Schreibrichtung des aktuellen Tabs */ all.forEach((k, i) => { if (!!k.rtl !== rtlNow) return; if (!pairMatches(k)) return; if (!val(k) && k !== cur) return; /* Paar hat in diesem Master keinen Wert */ if (!byL.has(k.left)) byL.set(k.left, []); byL.get(k.left).push({ k, i }); });
  const so = app.settings.kfSort || { c: 'left', d: 1 }; /* Glyphs: Spaltenköpfe Left/Right/Value sortieren, zweiter Klick kehrt um */
  const itemCmp = so.c === 'value' ? (a, b) => so.d * ((+val(a.k) || 0) - (+val(b.k) || 0)) || cmpSide(a.k.right, b.k.right) : so.c === 'right' ? (a, b) => so.d * cmpSide(a.k.right, b.k.right) : (a, b) => cmpSide(a.k.right, b.k.right);
  /* Handbuch (Kerning Window): flache Liste mit den Spalten Left, Value, Right – Klick auf einen Spaltenkopf sortiert, nochmal kehrt um */
  const rows = []; for (const arr of byL.values()) rows.push(...arr);
  const cmpRow = so.c === 'value' ? (a, b) => so.d * ((+val(a.k) || 0) - (+val(b.k) || 0)) || cmpSide(a.k.left, b.k.left) || cmpSide(a.k.right, b.k.right)
    : so.c === 'right' ? (a, b) => so.d * cmpSide(a.k.right, b.k.right) || cmpSide(a.k.left, b.k.left) : (a, b) => so.d * cmpSide(a.k.left, b.k.left) || cmpSide(a.k.right, b.k.right);
  rows.sort(cmpRow); const n = rows.length; void itemCmp;
  /* Ausnahme (Glyphe mit Gruppe auf dieser Seite): offenes Schloss wie im Info-Feld; Klick schließt es = Ausnahme entfernen */
  const grpOf = (s, sd) => { if (s[0] === '@') return s; const g = app.font.glyph(s); const n = g && (sd === 'L' ? g.rightGroup : g.leftGroup); return n ? '@' + n : null; };
  const excOf = (s, sd, i) => { if (s[0] === '@') return false; const k = all[i]; if (!k) return false; const G = grpOf(s, sd); if (!G) return false; /* echte Ausnahme: es gibt auch Gruppen-Kerning für diese Stelle */
    const other = sd === 'L' ? k.right : k.left, oG = grpOf(other, sd === 'L' ? 'R' : 'L'); return all.some((k2) => k2 !== k && !!k2.rtl === !!k.rtl && (sd === 'L' ? k2.left === G && (k2.right === other || k2.right === oG) : k2.right === G && (k2.left === other || k2.left === oG))); };
  const LOCK = '<svg viewBox="0 0 12 12" width="10" height="10"><rect x="2" y="5.5" width="8" height="5.5" rx="1" fill="currentColor"/><path d="M4 5.5V3.6a2.2 2.2 0 0 1 4.3-.6" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
  const side = (s, sd, i) => '<span class="' + (s[0] === '@' ? 'kfG' : 'kfN') + '"' + (s[0] === '@' ? ' data-gname="' + esc(s.slice(1)) + '" data-gside="' + sd + '" data-grow="' + (i ?? -1) + '" title="Double-click to rename the group"' : '') + '>' + esc(s) + (i != null && excOf(s, sd, i) ? '<button class="kfExc" data-kexc="' + i + '" title="Exception: overrides the group kerning. Click to close the lock and remove the exception (Alt: in all masters).">' + LOCK + '</button>' : '') + '</span>';
  const body = rows.map(({ k, i }) => '<div class="kfR kfFlat' + (k === cur ? ' on' : '') + (selRows.has(i) ? ' sel' : '') + '" data-row="' + i + '">' + side(k.left, 'L', i) + '<input data-kv="' + i + '" value="' + val(k) + '" inputmode="numeric" readonly title="Double-click to edit">' + side(k.right, 'R', i) + '<button class="kfDel" data-kdel="' + i + '" title="Delete pair in this master (Alt: in all masters)">×</button></div>').join('');
  el.innerHTML = '<div class="kfHead"><b>Kerning</b><span class="muted">' + esc(app.font.masterLabel(app.master)) + '</span>' + (rtlNow ? '<span class="kfDir" title="Right-to-left kerning (writing direction of the current tab)">RTL</span>' : '') + '<span class="spacer"></span><button class="kfX" title="Close">×</button></div>' +
    '<div class="kfSearch"><input id="kfQ" placeholder="Search glyph or @group" value="' + esc(q) + '" spellcheck="false"><button class="kfOpt' + (JSON.stringify(kfo()) !== JSON.stringify({ mode: 'contains', side: 'both', kind: 'any', fsel: false }) ? ' on' : '') + '" title="Search options">⋯</button></div>' +
    '<div class="kfCols">' + [['left', 'Left'], ['value', 'Value'], ['right', 'Right']].map(([c, l]) => '<button data-ksort="' + c + '" class="' + (so.c === c ? 'on' : '') + '">' + l + (so.c === c ? (so.d > 0 ? ' ▲' : ' ▼') : '') + '</button>').join('') + '</div>' +
    '<div class="kfList" tabindex="0">' + (body || '<div class="hint" style="padding:10px">No kerning pairs' + (q ? ' match.' : ' yet. Text tool: put the cursor between two glyphs and press Ctrl+Alt+← / →.') + '</div>') + '</div>' +
    '<div class="kfFoot"><button class="kfMinus" title="Delete the selected pairs in this master (Alt: in all masters). Ctrl+C / Ctrl+V copy pairs to another master."' + (selRows.size ? '' : ' disabled') + '>−</button><span>' + n + (n === 1 ? ' Pair' : ' Pairs') + (pr && !cur ? ' · <i>' + esc(pr[0]) + ' ' + esc(pr[1]) + ': no pair</i>' : '') + '</span><span class="spacer"></span><button class="kfGear" title="More"><svg viewBox="0 0 16 16" width="13" height="13"><path fill="currentColor" d="M6.6 1h2.8l.4 1.9 1.3.6 1.7-1 2 2-1 1.7.6 1.3 1.9.4v2.8l-1.9.4-.6 1.3 1 1.7-2 2-1.7-1-1.3.6-.4 1.9H6.6l-.4-1.9-1.3-.6-1.7 1-2-2 1-1.7-.6-1.3L0 9.4V6.6l1.9-.4.6-1.3-1-1.7 2-2 1.7 1 1.3-.6zM8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z"/></svg></button></div>';
  { const L2 = el.querySelector('.kfList'); L2.scrollTop = sc0; if (hadF) L2.focus({ preventScroll: true }); }
  const on = el.querySelector('.kfR.on'); if (on) { const L = el.querySelector('.kfList'); const t = on.offsetTop - L.offsetTop; if (t < L.scrollTop || t > L.scrollTop + L.clientHeight - 24) L.scrollTop = t - L.clientHeight / 2; }
}

// ---- Handbuch D40/D41: Klick zeigt das Paar im Edit-View (eigener, wiederverwendeter Tab), Pfeile hoch/runter laufen durch,
// Gruppen zeigen ein Beispiel, „Show All Glyphs“ alle Glyphen der Gruppe(n) ----
const members = (sd, isLeft, rtl) => sd[0] === '@' ? app.font.glyphs.filter((g) => ((isLeft !== !!rtl) ? g.rightGroup : g.leftGroup) === sd.slice(1)).map((g) => g.name) : (app.font.glyph(sd) ? [sd] : []);
function showText(names, cursorAt, rtl) {
  const t0 = curTab(); const inTab = t0 && t0.type === 'edit' && !t0.kfTab;
  if (inTab && cursorAt != null && names.length === 2) { for (let i = 0; i + 1 < t0.text.length; i++) if (t0.text[i] === names[0] && t0.text[i + 1] === names[1]) { t0.active = i; t0.cursor = i + 1; changed('tab'); return; } }
  let t = app.tabs.find((x) => x.kfTab); const keep = app.tool;
  if (t) app.tab = app.tabs.indexOf(t);
  openEdit(names, !t); t = curTab(); t.kfTab = true; if (rtl != null) { t.rtl = !!rtl; t.rtlManual = true; t.vertical = false; } if (cursorAt != null) { t.active = cursorAt - 1; t.cursor = cursorAt; } if (keep === 'text') app.tool = 'text';
  changed('tab');
}
function showPair(k) { if (!k) return; const a = members(k.left, true, k.rtl)[0], b = members(k.right, false, k.rtl)[0]; if (a && b) showText([a, b], 1, !!k.rtl); }
function showAllGlyphs(k) {
  const A = members(k.left, true, k.rtl), B = members(k.right, false, k.rtl); if (!A.length || !B.length) return; const sp = app.font.glyph('space') ? 'space' : '\n'; const out = []; let n = 0;
  for (const a of A) { for (const b of B) { if (n++ >= 400) break; out.push(a, b, sp); } out.push('\n'); }
  while (out.length && (out[out.length - 1] === '\n' || out[out.length - 1] === sp)) out.pop(); showText(out, 1, !!k.rtl);
  if (n > 400) toast('Showing the first 400 combinations.', 'info');
}
function stepPair(d, extend) {
  const rows = [...el.querySelectorAll('.kfR')].map((r) => +r.dataset.row); if (!rows.length) return;
  const at = rows.indexOf(lastRow); const j = at < 0 ? (d > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, at + d)); const i = rows[j];
  if (extend) selRows.add(i); else selRows = new Set([i]); lastRow = i; paintSel(); showPair(K()[i]);
  const r = el.querySelector('.kfR[data-row="' + i + '"]'); if (r) r.scrollIntoView({ block: 'nearest' }); const L = el.querySelector('.kfList'); if (L) L.focus({ preventScroll: true });
}
export const __kfShow = { showPair, showAllGlyphs, stepPair };
function paintSel() { el.querySelectorAll('.kfR').forEach((r) => r.classList.toggle('sel', selRows.has(+r.dataset.row))); const mb = el.querySelector('.kfMinus'); if (mb) mb.disabled = !selRows.size; }
// ---- Handbuch D45: Paare löschen – im aktuellen Master, mit Alt in allen Mastern ----
function deletePairs(idxs, all) {
  idxs = [...new Set(idxs)].filter((i) => K()[i]).sort((a, b) => b - a); if (!idxs.length) { toast('Select pairs first (click, Ctrl/Shift-click).', 'info'); return; }
  const ms = app.font.masters;
  editFont(all ? 'Delete Kerning (all masters)' : 'Delete Kerning', () => { const arr = K(); for (const i of idxs) { const k = arr[i];
    if (all) { arr.splice(i, 1); continue; }
    k.mv = k.mv || {}; for (const m of ms) if (k.mv[m] == null) k.mv[m] = +k.value || 0; k.mv[app.master] = 0; k.value = +k.mv[ms[0]] || 0;
    if (ms.every((m) => !+k.mv[m])) arr.splice(i, 1); } });
  selRows = new Set(); lastRow = null; toast(idxs.length + ' pair(s) deleted' + (all ? ' in all masters.' : ' in ' + app.master + '.'), 'ok', 2200);
}
// ---- Handbuch D44: Paare kopieren und in einen anderen Master einfügen (Überschreiben oder Behalten) ----
function copyPairs() {
  const rows = [...selRows].map((i) => K()[i]).filter(Boolean); if (!rows.length) { toast('Select pairs first (click, Ctrl/Shift-click).', 'info'); return; }
  clip = rows.map((k) => ({ left: k.left, right: k.right, v: val(k) })); toast(clip.length + ' pair(s) copied from ' + app.master + '. Switch to another master and paste (Ctrl+V).', 'ok', 3500);
}
async function pastePairs() {
  if (!clip || !clip.length) { toast('Copy pairs first (select them, Ctrl+C).', 'info'); return; }
  const ex = (c) => K().find((k) => k.left === c.left && k.right === c.right);
  const clash = clip.filter((c) => { const k = ex(c); return k && val(k) && val(k) !== c.v; });
  let over = true;
  if (clash.length) { const r = await dialog('Paste Kerning', '<p>' + clash.length + ' of ' + clip.length + ' pairs already have a different value in ' + esc(app.master) + '.</p>', [{ label: 'Cancel', value: null }, { label: 'Keep Existing', value: 'keep' }, { label: 'Overwrite', primary: true, value: 'over' }]); if (!r) return; over = r === 'over'; }
  const ms = app.font.masters; let n = 0;
  editFont('Paste Kerning', () => { for (const c of clip) { let k = ex(c); if (k && val(k) && !over) continue;
    if (!k) { k = { left: c.left, right: c.right, value: 0, mv: {} }; for (const m of ms) k.mv[m] = 0; K().push(k); } else { k.mv = k.mv || {}; for (const m of ms) if (k.mv[m] == null) k.mv[m] = +k.value || 0; }
    k.mv[app.master] = c.v; k.value = +k.mv[ms[0]] || 0; n++; } });
  toast(n + ' pair(s) pasted into ' + app.master + '.', 'ok', 2500);
}
// ---- Handbuch D43: Gruppe umbenennen – nur dieses Paar oder in der ganzen Schrift ----
async function renameGroup(name, sd, row) {
  const prop = sd === 'L' ? 'rightGroup' : 'leftGroup'; /* linke Seite eines Paares = rechte Gruppe der Glyphe */
  const r = await dialog('Rename Kerning Group', '<label class="dlgRow"><span>New name</span><input id="kgNew" value="' + esc(name) + '" spellcheck="false"></label><div class="hint">' + (sd === 'L' ? 'Left' : 'Right') + ' side of the pair (the glyphs’ ' + (sd === 'L' ? 'right' : 'left') + ' group).</div>',
    [{ label: 'Cancel', value: null }].concat(row >= 0 ? [{ label: 'Only This Pair', value: 'pair' }] : []).concat([{ label: 'Rename in Font', primary: true, value: 'font' }]));
  if (!r) return; const nn = (document.getElementById('kgNew').value || '').trim().replace(/^@/, '');
  if (!nn || nn === name) return; if (!/^[A-Za-z0-9_.\-]+$/.test(nn)) { toast('Kerning group names may only use A–Z, a–z, 0–9, “_”, “.” and “-”.', 'warn', 3500); return; }
  const key = sd === 'L' ? 'left' : 'right';
  if (r === 'pair') { const k = K()[row]; if (!k) return; editFont('Rename Kerning Group', () => { k[key] = '@' + nn; }); toast('Pair now uses @' + nn + '.', 'ok'); return; }
  let g = 0, p = 0; editFont('Rename Kerning Group', (f) => { for (const x of f.glyphs) if (x[prop] === name) { x[prop] = nn; g++; } for (const k of K()) if (k[key] === '@' + name) { k[key] = '@' + nn; p++; } });
  toast('@' + name + ' → @' + nn + ': ' + g + ' glyph(s), ' + p + ' pair(s).', 'ok', 3000);
}
export const __kf = { deletePairs, copyPairs, pastePairs, renameGroup, sel: (s) => { selRows = new Set(s); render(); } };
