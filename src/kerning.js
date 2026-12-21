// Ductus – Kerning: Paare mit Gruppen (@Gruppe) oder als Ausnahme, Werte je Master
import { app, changed, editFont, toast, snapshotFont, recordFont } from './app.js';
import { kernValue } from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Welcher Eintrag gilt für das Paar? (Ausnahme vor Gruppe, wie Glyphs)
export function pairKeys(left, right, exception) {
  const L = app.font.glyph(left), R = app.font.glyph(right);
  const lk = !exception && L && L.rightGroup ? '@' + L.rightGroup : left, rk = !exception && R && R.leftGroup ? '@' + R.leftGroup : right;
  return [lk, rk];
}
export function findEntry(left, right) {
  const L = app.font.glyph(left), R = app.font.glyph(right); const lks = [left, L && L.rightGroup ? '@' + L.rightGroup : null], rks = [right, R && R.leftGroup ? '@' + R.leftGroup : null];
  for (const a of lks) for (const b of rks) { if (!a || !b) continue; const k = (app.font.project.kerning || []).find((x) => x.left === a && x.right === b); if (k) return k; }
  return null;
}
export function setKern(left, right, value, opts = {}) {
  const master = app.master; const p = app.font.project; p.kerning = p.kerning || [];
  let e = opts.exception ? p.kerning.find((x) => x.left === left && x.right === right) : findEntry(left, right);
  if (!e) { const [a, b] = pairKeys(left, right, opts.exception); e = { left: a, right: b, mv: {}, value: 0 }; p.kerning.push(e); }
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
  editFont('Kerning', () => { const cur = exception ? (() => { const e = app.font.project.kerning.find((x) => x.left === left && x.right === right); return e ? (e.mv && e.mv[app.master] != null ? +e.mv[app.master] : +e.value || 0) : kernValue(app.font, left, right, app.master); })() : kernValue(app.font, left, right, app.master); setKern(left, right, cur + delta, { exception }); });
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
