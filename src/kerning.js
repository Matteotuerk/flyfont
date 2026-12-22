// Ductus – Kerning: Paare mit Gruppen (@Gruppe) oder als Ausnahme, Werte je Master
import { app, changed, editFont, toast, snapshotFont, recordFont, curTab } from './app.js';
import { kernValue } from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Welcher Eintrag gilt für das Paar? (Ausnahme vor Gruppe, wie Glyphs)
/* Rechts-nach-links-Kerning wie Glyphs: gilt im Tab mit Schreibrichtung RTL; eigene Paare (k.rtl), logische Reihenfolge, erste Glyphe über ihre linke Gruppe */
export function kernRTL() { const t = curTab(); return !!(t && t.type === 'edit' && t.rtl && !t.vertical); }
const sideGroups = (left, right, rtl) => { const L = app.font.glyph(left), R = app.font.glyph(right); return [L ? (rtl ? L.leftGroup : L.rightGroup) : null, R ? (rtl ? R.rightGroup : R.leftGroup) : null]; };
export function pairKeys(left, right, exception, rtl = kernRTL()) {
  const [gl, gr] = sideGroups(left, right, rtl);
  const lk = !exception && gl ? '@' + gl : left, rk = !exception && gr ? '@' + gr : right;
  return [lk, rk];
}
export function findEntry(left, right, rtl = kernRTL()) {
  const [gl, gr] = sideGroups(left, right, rtl); const lks = [left, gl ? '@' + gl : null], rks = [right, gr ? '@' + gr : null];
  for (const a of lks) for (const b of rks) { if (!a || !b) continue; const k = (app.font.project.kerning || []).find((x) => x.left === a && x.right === b && !!x.rtl === rtl); if (k) return k; }
  return null;
}
export function setKern(left, right, value, opts = {}) {
  const master = app.master; const p = app.font.project; p.kerning = p.kerning || []; const rtl = opts.rtl ?? kernRTL();
  let e = opts.exception ? p.kerning.find((x) => x.left === left && x.right === right && !!x.rtl === rtl) : findEntry(left, right, rtl);
  if (!e) { const [a, b] = pairKeys(left, right, opts.exception, rtl); e = { left: a, right: b, mv: {}, value: 0 }; if (rtl) e.rtl = true;
    if (opts.exception) { /* HS3-198: eine neue Ausnahme gilt nur im aktuellen Master – die anderen behalten ihren bisherigen (Gruppen-)Wert */ for (const m of app.font.masters) e.mv[m] = Math.round(kernValue(app.font, left, right, m, rtl) || 0); e.value = e.mv[app.font.masters[0]] || 0; opts = { ...opts, keepZero: true }; }
    else for (const m of app.font.masters) e.mv[m] = 0; /* HS3-191: ein neues Paar gilt nur im aktuellen Master, die anderen bekommen 0 statt den Wert zu erben */
    p.kerning.push(e); }
  e.mv = e.mv || {}; e.mv[master] = Math.round(value); if (master === app.font.masters[0]) e.value = Math.round(value);
  // Paar ohne Werte entfernen
  if (!opts.keepZero && Object.values(e.mv).every((v) => !v) && !e.value) p.kerning.splice(p.kerning.indexOf(e), 1);
  return e;
}
/* Leeres Kern-Feld wie Glyphs: Paar für diesen Master entfernen (ganz, wenn kein anderer Master einen Wert hat) */
export function delKern(left, right) {
  const p = app.font.project; const e = findEntry(left, right); if (!e) return;
  const ms = app.font.masters; const others = ms.filter((m) => m !== app.master).some((m) => e.mv && e.mv[m] != null && +e.mv[m]);
  if (!others) { p.kerning.splice(p.kerning.indexOf(e), 1); return; }
  e.mv[app.master] = 0; if (app.master === ms[0]) e.value = 0;
}
export function adjustKern(left, right, delta, exception) {
  if (!app.font.glyph(left) || !app.font.glyph(right)) return;
  const rtl = kernRTL();
  editFont('Kerning', () => { const cur = exception ? (() => { const e = app.font.project.kerning.find((x) => x.left === left && x.right === right && !!x.rtl === rtl); return e ? (e.mv && e.mv[app.master] != null ? +e.mv[app.master] : +e.value || 0) : kernValue(app.font, left, right, app.master, rtl); })() : kernValue(app.font, left, right, app.master, rtl); setKern(left, right, cur + delta, { exception, rtl }); });
}

// ---- Kerning-Fenster ----
let root, before, filter = '';
export function openKerning() {
  root = document.getElementById('sheet'); before = snapshotFont(); root.hidden = false; render();
  root.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); };
}
function close() { if (JSON.stringify(before.project.kerning) !== JSON.stringify(app.font.project.kerning)) recordFont('Kerning bearbeiten', before); root.hidden = true; changed('font'); }
function render() {
  const p = app.font.project; const m = app.master; const list = (p.kerning || []).map((k, i) => ({ k, i })).filter(({ k }) => !filter || (k.left + ' ' + k.right).toLowerCase().includes(filter.toLowerCase()));
  const val = (k) => (k.mv && k.mv[m] != null ? k.mv[m] : k.value);
  const rows = list.slice(0, 800).map(({ k, i }) => '<tr><td class="' + (k.left[0] === '@' ? 'grp' : '') + '">' + esc(k.left) + '</td><td class="' + (k.right[0] === '@' ? 'grp' : '') + '">' + esc(k.right) + '</td><td><input data-ki="' + i + '" value="' + esc(val(k) ?? 0) + '"></td><td><button class="pbtn" data-kdel="' + i + '" title="Delete pair">×</button></td></tr>').join('');
  root.innerHTML = '<div class="shBox"><nav class="shNav"><div class="shTitle">Kerning</div><div class="muted" style="padding:6px 10px">' + (p.kerning || []).length + ' pairs<br>Master: ' + esc(m) + '</div><div class="hint" style="padding:8px 10px">Kerning in the text line: Text tool (T), cursor between two glyphs, then <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> (with Shift in steps of 1).<br><br><b>@name</b> = group.</div></nav><div class="shBody"><h3>Kerning Pairs</h3><label class="search" style="width:260px;margin-bottom:8px"><input id="kFilter" placeholder="Filter, e.g. @A or T" value="' + esc(filter) + '"></label><table class="kTab"><thead><tr><th>Left</th><th>Right</th><th>Value</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="4" class="muted">No pairs yet.</td></tr>') + '</tbody></table>' + (list.length > 800 ? '<div class="hint">First 800 of ' + list.length + ' shown – please filter.</div>' : '') + '</div><button class="shClose">Done</button></div>';
  root.querySelector('.shClose').onclick = close;
  const f = root.querySelector('#kFilter'); f.oninput = () => { filter = f.value; const pos = f.selectionStart; render(); const nf = root.querySelector('#kFilter'); nf.focus(); nf.setSelectionRange(pos, pos); };
  root.onclick = (e) => { if (e.target === root) close(); const d = e.target.closest('[data-kdel]'); if (d) { p.kerning.splice(+d.dataset.kdel, 1); render(); } };
  root.onchange = (e) => { const t = e.target; if (t.dataset.ki != null) { const k = p.kerning[+t.dataset.ki]; const v = Math.round(+t.value || 0); k.mv = k.mv || {}; k.mv[m] = v; if (m === app.font.masters[0]) k.value = v; } };
}
