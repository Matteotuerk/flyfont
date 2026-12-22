// Ductus – Window › Kerning: all pairs of a master with search, sorting, exceptions, Clean Up and Compress
import { app, changed, snapshotFont, recordFont, toast, editFont } from './app.js';
import { openEdit } from './main.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let root, before, master, sel = new Set(), anchorRow = null, qMode = 'contains', onlySel = false, fL = '', fR = '', sortBy = 'left', sortDir = 1, only = 'all', onKey = null, limit = 500;
const LOCKI = '<svg viewBox="0 0 12 12" width="11" height="11"><rect x="2" y="5.2" width="8" height="5.6" rx="1" fill="currentColor"/><path d="M4 5.2V3.8a2 2 0 0 1 4 0V5.2" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
const K = () => app.font.project.kerning || (app.font.project.kerning = []);
const val = (k, m = master) => +(k.mv && k.mv[m] != null ? k.mv[m] : k.value) || 0;
const kindOf = (k) => (k.left[0] === '@' ? 'G' : 'g') + (k.right[0] === '@' ? 'G' : 'g');
// an exception: glyph-level on a side where that glyph has a kerning group
function isException(k) { const L = k.left[0] !== '@' && app.font.glyph(k.left), R = k.right[0] !== '@' && app.font.glyph(k.right); return !!((L && L.rightGroup) || (R && R.leftGroup)); }
/* Suche wie Glyphs: enthält / ist genau / beginnt mit / endet mit / enthält nicht; bei Gruppen zählt auch ein Mitglied, das genau so heißt */
const matches = (side, q) => { if (!q) return true; q = q.toLowerCase(); const t = side.toLowerCase(), bare = t.replace(/^@/, ''), qb = q.replace(/^@/, '');
  const member = side[0] === '@' && app.font.glyphs.some((x) => (x.leftGroup === side.slice(1) || x.rightGroup === side.slice(1)) && x.name.toLowerCase() === q);
  if (qMode === 'not') return !t.includes(q); if (qMode === 'is') return bare === qb || member; if (qMode === 'begins') return bare.startsWith(qb); if (qMode === 'ends') return t.endsWith(q);
  return t.includes(q) || member; };
const inFontSel = (side, left) => { const fs = app.fontSel; if (!fs || !fs.size) return true; if (side[0] !== '@') return fs.has(side); const g = side.slice(1); return app.font.glyphs.some((x) => fs.has(x.name) && (left ? x.rightGroup : x.leftGroup) === g); };
function rows() {
  let list = K().map((k, i) => ({ k, i })).filter(({ k }) => matches(k.left, fL) && matches(k.right, fR) && (!onlySel || (inFontSel(k.left, true) || inFontSel(k.right, false))));
  if (only === 'groups') list = list.filter(({ k }) => kindOf(k) === 'GG'); else if (only === 'exc') list = list.filter(({ k }) => isException(k)); else if (only === 'glyphs') list = list.filter(({ k }) => kindOf(k) !== 'GG');
  const key = { left: ({ k }) => k.left.replace(/^@/, ''), right: ({ k }) => k.right.replace(/^@/, ''), value: ({ k }) => val(k) }[sortBy];
  list.sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'number' ? x - y : x < y ? -1 : x > y ? 1 : 0) * sortDir; });
  return list;
}
export function openKerningWindow() {
  root = document.getElementById('sheet'); before = snapshotFont(); master = app.master; sel = new Set(); anchorRow = null; limit = 500; root.hidden = false; render();
  if (onKey) window.removeEventListener('keydown', onKey, true);
  onKey = (e) => { if (root.hidden) return; if (document.activeElement && document.activeElement.classList.contains('kwRen')) return; if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName)) { e.stopPropagation(); tableKey(e); } };
  window.addEventListener('keydown', onKey, true);
}
/* Bedien-Abgleich KN15: Pfeile laufen durch die Paare (Umschalt erweitert), Entf löscht die gewählten, Strg+A wählt alle */
function tableKey(e) {
  const vis = rows().slice(0, limit).map((x) => x.i); if (!vis.length) return;
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey) { e.preventDefault(); const cur = anchorRow != null ? vis.indexOf(anchorRow) : -1; const j = Math.max(0, Math.min(vis.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1))); if (!e.shiftKey) sel.clear(); sel.add(vis[j]); anchorRow = vis[j]; render(); const r = root.querySelector('tr[data-row="' + vis[j] + '"]'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' }); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) { e.preventDefault(); app.font.project.kerning = K().filter((k, i) => !sel.has(i)); sel.clear(); anchorRow = null; render(); return; }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); vis.forEach((i) => sel.add(i)); render(); }
}
const grpSig = (glyphs) => glyphs.map((g) => (g.leftGroup || '') + '|' + (g.rightGroup || '')).join(',');
function close() { if (JSON.stringify(before.project.kerning || []) !== JSON.stringify(app.font.project.kerning || []) || grpSig(before.glyphs || []) !== grpSig(app.font.glyphs)) recordFont('Edit Kerning', before); root.hidden = true; window.removeEventListener('keydown', onKey, true); onKey = null; changed('font'); }
function render() {
  const list = rows(); const all = K(); const ms = app.font.masters;
  const sh = (id, lbl) => '<th data-sort="' + id + '" class="' + (sortBy === id ? 'on' : '') + '">' + lbl + (sortBy === id ? (sortDir > 0 ? ' ▲' : ' ▼') : '') + '</th>';
  const side = (s, lr) => '<td class="' + (s[0] === '@' ? 'grp' : '') + '"' + (s[0] === '@' ? ' data-grp="' + lr + esc(s.slice(1)) + '" title="Double-click to rename the group"' : '') + '>' + esc(s) + '</td>';
  const tr = list.slice(0, limit).map(({ k, i }) => '<tr data-row="' + i + '"' + (sel.has(i) ? ' class="sel"' : '') + '>' + '<td class="kwLock">' + (isException(k) ? '<span title="Exception: this glyph keeps its own kerning instead of the group kerning">' + LOCKI + '</span>' : '') + '</td>' + side(k.left, 'L') + side(k.right, 'R') + '<td><input data-ki="' + i + '" value="' + val(k) + '"></td><td><button class="pbtn" data-kopen="' + i + '" title="Show the pair in a new tab">↗</button><button class="pbtn" data-kdel="' + i + '" title="Delete pair">×</button></td></tr>').join('');
  const cnt = { all: all.length, groups: all.filter((k) => kindOf(k) === 'GG').length, exc: all.filter(isException).length };
  root.innerHTML = '<div class="shBox kwBox"><nav class="shNav"><div class="shTitle">Kerning</div>' +
    '<label class="kwM">Master <select id="kwMaster">' + ms.map((m) => '<option value="' + esc(m) + '"' + (m === master ? ' selected' : '') + '>' + esc(app.font.masterLabel(m)) + '</option>').join('') + '</select></label>' +
    ['all:All pairs:' + cnt.all, 'groups:Group – group:' + cnt.groups, 'glyphs:With glyphs:' + (cnt.all - cnt.groups), 'exc:Exceptions:' + cnt.exc].map((x) => { const [id, l, n] = x.split(':'); return '<button class="shItem' + (only === id ? ' on' : '') + '" data-only="' + id + '">' + l + '<span class="muted"> ' + n + '</span></button>'; }).join('') +
    '<div class="kwTools"><button class="pbtn" id="kwClean" title="Remove pairs with 0 in every master, pairs with missing glyphs and groups no glyph uses">Clean Up</button><button class="pbtn" id="kwCompress" title="Turn glyph pairs into group pairs where possible; remove exceptions that have the same value as their group pair">Compress</button></div>' +
    (ms.length > 1 ? '<div class="kwTools"><select id="kwFrom" title="Master to copy from">' + ms.filter((m) => m !== master).map((m) => '<option value="' + esc(m) + '">' + esc(app.font.masterLabel(m)) + '</option>').join('') + '</select><button class="pbtn" id="kwCopyM" title="Copy all kerning values (or the selected pairs) from that master into the current master">Copy into ' + esc(app.font.masterLabel(master)) + '</button></div>' : '') +
    '<div class="kwTools kwSelT"' + (sel.size ? '' : ' hidden') + '><span class="muted" id="kwSelN">' + sel.size + ' selected</span><input id="kwSetV" type="number" placeholder="Value" style="width:64px"><button class="pbtn" id="kwSetBtn">Set</button><button class="pbtn" id="kwDelSel">Delete</button></div>' +
    '<div class="hint" style="padding:8px 10px">Kerning in the text: Text tool, cursor between two glyphs, <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd>. The lock in the info box makes an exception. Click rows with <kbd>Shift</kbd> or <kbd>Ctrl</kbd> to select several; double-click a group to rename it.</div></nav>' +
    '<section class="shMain"><button class="shClose" title="Close (Esc)">×</button><div class="kwSearch"><input id="kwL" placeholder="Left glyph or @group" value="' + esc(fL) + '" spellcheck="false"><input id="kwR" placeholder="Right glyph or @group" value="' + esc(fR) + '" spellcheck="false"><select id="kwMode" title="How the search text is compared">' + [['contains', 'contains'], ['is', 'is'], ['begins', 'begins with'], ['ends', 'ends with'], ['not', 'does not contain']].map(([v, l]) => '<option value="' + v + '"' + (qMode === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select><label class="chk" title="Only pairs with a glyph (or its group) selected in the font view"><input type="checkbox" id="kwOnlySel"' + (onlySel ? ' checked' : '') + '> Selected glyphs</label><span class="muted">' + list.length + ' shown</span></div>' +
    '<table class="kwTable kTab"><thead><tr><th></th>' + sh('left', 'Left') + sh('right', 'Right') + sh('value', 'Value') + '<th></th></tr></thead><tbody>' + tr + '</tbody></table>' +
    (list.length > limit ? '<button class="pbtn" id="kwMore">Show more (' + (list.length - limit) + ' more)</button>' : '') +
    '<div class="kwAdd"><input id="kwAL" placeholder="Left" spellcheck="false"><input id="kwAR" placeholder="Right" spellcheck="false"><input id="kwAV" placeholder="Value" type="number"><button class="pbtn" id="kwAddBtn">Add Pair</button></div></section></div>';
  root.querySelector('.shClose').onclick = close;
  const keep = (id) => { const el = root.querySelector('#' + id); el.oninput = () => { if (id === 'kwL') fL = el.value; else fR = el.value; const pos = el.selectionStart; render(); const n = root.querySelector('#' + id); n.focus(); n.setSelectionRange(pos, pos); }; };
  keep('kwL'); keep('kwR');
  root.querySelector('#kwMaster').onchange = (e) => { master = e.target.value; render(); };
  root.querySelector('#kwMode').onchange = (e) => { qMode = e.target.value; render(); };
  root.querySelector('#kwOnlySel').onchange = (e) => { onlySel = e.target.checked; render(); };
  root.ondblclick = (e) => { const c = e.target.closest('[data-grp]'); if (c) renameInline(c); };
  root.onclick = (e) => {
    if (e.target === root) return close(); const T = e.target;
    const s = T.closest('[data-sort]'); if (s) { if (sortBy === s.dataset.sort) sortDir = -sortDir; else { sortBy = s.dataset.sort; sortDir = 1; } return render(); }
    const o = T.closest('[data-only]'); if (o) { only = o.dataset.only; return render(); }
    const d = T.closest('[data-kdel]'); if (d) { K().splice(+d.dataset.kdel, 1); sel.clear(); anchorRow = null; return render(); }
    const op = T.closest('[data-kopen]'); if (op) { const k = K()[+op.dataset.kopen]; const pick = (sd, i) => (sd[0] === '@' ? (app.font.glyphs.find((g) => (i ? g.leftGroup : g.rightGroup) === sd.slice(1)) || {}).name : sd); const a = pick(k.left, 0), b = pick(k.right, 1); if (a && b) { close(); openEdit([a, b], true); } return; }
    if (T.id === 'kwCopyM') { const from = root.querySelector('#kwFrom').value; const n = copyKerningMaster(K(), from, master, app.font.masters[0], sel.size ? [...sel] : null); toast(n + ' value' + (n === 1 ? '' : 's') + ' copied from ' + from + '.', 'ok', 2500); return render(); }
    if (T.id === 'kwSetBtn') { const v = Math.round(+root.querySelector('#kwSetV').value || 0); for (const i of sel) { const k = K()[i]; if (!k) continue; k.mv = k.mv || {}; k.mv[master] = v; if (master === app.font.masters[0]) k.value = v; } return render(); }
    if (T.id === 'kwDelSel') { app.font.project.kerning = K().filter((k, i) => !sel.has(i)); sel.clear(); anchorRow = null; return render(); }
    const row = T.closest('tr[data-row]'); if (row && !T.closest('input,button')) { const i = +row.dataset.row; const vis = rows().map((x) => x.i);
      if (e.shiftKey && anchorRow != null) { const a = vis.indexOf(anchorRow), b = vis.indexOf(i); if (!(e.ctrlKey || e.metaKey)) sel.clear(); for (let j = Math.min(a, b); j <= Math.max(a, b); j++) if (j >= 0) sel.add(vis[j]); }
      else if (e.ctrlKey || e.metaKey) { if (sel.has(i)) sel.delete(i); else sel.add(i); anchorRow = i; }
      else { sel.clear(); sel.add(i); anchorRow = i; }
      return showSel(); }
    if (T.id === 'kwMore') { limit += 1000; return render(); }
    if (T.id === 'kwClean') return cleanUp();
    if (T.id === 'kwCompress') return compress();
    if (T.id === 'kwAddBtn') return addPair();
  };
  root.onchange = (e) => { const t = e.target; if (t.dataset.ki != null) { const k = K()[+t.dataset.ki]; const v = Math.round(+t.value || 0); k.mv = k.mv || {}; k.mv[master] = v; if (master === app.font.masters[0]) k.value = v; changed('view'); } };
}
function showSel() { /* nur Markierung auffrischen, damit ein Doppelklick dieselbe Zelle trifft */
  root.querySelectorAll('.kwTable tr[data-row]').forEach((r) => r.classList.toggle('sel', sel.has(+r.dataset.row)));
  const t = root.querySelector('.kwSelT'); t.hidden = !sel.size; root.querySelector('#kwSelN').textContent = sel.size + ' selected';
}
function addPair() {
  const l = root.querySelector('#kwAL').value.trim(), r = root.querySelector('#kwAR').value.trim(), v = Math.round(+root.querySelector('#kwAV').value || 0);
  const ok = (s, side) => (s[0] === '@' ? app.font.glyphs.some((g) => (side ? g.leftGroup : g.rightGroup) === s.slice(1)) : !!app.font.glyph(s));
  if (!l || !r) return toast('Enter a left and a right glyph (or @group).', 'info'); if (!ok(l, 0) || !ok(r, 1)) return toast('“' + (!ok(l, 0) ? l : r) + '” is not a glyph or a group of this font.', 'warn', 3000);
  let k = K().find((x) => x.left === l && x.right === r); if (!k) { k = { left: l, right: r, value: 0, mv: {} }; K().push(k); }
  k.mv = k.mv || {}; k.mv[master] = v; if (master === app.font.masters[0]) k.value = v; fL = l; fR = r; render();
}
export function cleanUpKerning(kern, font) {
  const used = { L: new Set(), R: new Set() }; for (const g of font.glyphs) { if (g.rightGroup) used.L.add('@' + g.rightGroup); if (g.leftGroup) used.R.add('@' + g.leftGroup); }
  const exists = (s, side) => (s[0] === '@' ? used[side].has(s) : !!font.glyph(s));
  const n0 = kern.length; const out = kern.filter((k) => exists(k.left, 'L') && exists(k.right, 'R') && (+k.value || Object.values(k.mv || {}).some((v) => +v)));
  return { out, removed: n0 - out.length };
}
function cleanUp() { const r = cleanUpKerning(K(), app.font); app.font.project.kerning = r.out; toast(r.removed ? r.removed + ' pair' + (r.removed > 1 ? 's' : '') + ' removed.' : 'Nothing to clean up.', 'ok', 2500); render(); }
// Compress: glyph pairs → group pairs where the group pair does not exist yet; exceptions equal to their group pair are removed
export function compressKerning(kern, font) {
  const ms = font.masters; const vals = (k) => ms.map((m) => +(k.mv && k.mv[m] != null ? k.mv[m] : k.value) || 0).join(',');
  const key = (l, r) => l + '\u0000' + r; const map = new Map(kern.map((k) => [key(k.left, k.right), k]));
  let conv = 0, rem = 0; const out = [];
  for (const k of kern) {
    const L = k.left[0] !== '@' && font.glyph(k.left), R = k.right[0] !== '@' && font.glyph(k.right);
    const gl = L && L.rightGroup ? '@' + L.rightGroup : k.left, gr = R && R.leftGroup ? '@' + R.leftGroup : k.right;
    if (gl === k.left && gr === k.right) { out.push(k); continue; }
    const g = map.get(key(gl, gr));
    if (g && g !== k) { if (vals(g) === vals(k)) { rem++; continue; } out.push(k); continue; }
    map.delete(key(k.left, k.right)); k.left = gl; k.right = gr; map.set(key(gl, gr), k); conv++; out.push(k);
  }
  return { out, conv, rem };
}
function compress() { const r = compressKerning(K(), app.font); app.font.project.kerning = r.out; toast(r.conv + ' pair' + (r.conv === 1 ? '' : 's') + ' turned into group kerning, ' + r.rem + ' redundant exception' + (r.rem === 1 ? '' : 's') + ' removed.', 'ok', 3500); render(); }

/* Kerning eines Masters in einen anderen kopieren (alle Paare oder nur die gewählten Zeilen) */
export function copyKerningMaster(kern, from, to, first, only) {
  let n = 0; kern.forEach((k, i) => { if (only && !only.includes(i)) return; const v = +(k.mv && k.mv[from] != null ? k.mv[from] : k.value) || 0; k.mv = k.mv || {}; k.mv[to] = v; if (to === first) k.value = v; n++; }); return n;
}
/* Kerning-Gruppe umbenennen: L = linke Seite eines Paars (Glyphen mit dieser rechten Gruppe), R = rechte Seite */
export function renameKerningGroup(font, side, oldName, newName) {
  newName = String(newName || '').trim().replace(/^@/, ''); if (!newName || newName === oldName) return 0; if (!/^[A-Za-z0-9_.\-]+$/.test(newName)) throw new Error('Group names may contain letters, digits, period, hyphen and underscore.');
  const key = side === 'L' ? 'rightGroup' : 'leftGroup'; let n = 0; for (const g of font.glyphs) if (g[key] === oldName) { g[key] = newName; n++; }
  const kern = font.project.kerning || []; const f = side === 'L' ? 'left' : 'right'; const o = '@' + oldName, nn = '@' + newName;
  for (const k of kern) if (k[f] === o) k[f] = nn;
  /* doppelte Paare nach dem Umbenennen zusammenführen (das umbenannte gewinnt) */
  const seen = new Map(); for (let i = kern.length - 1; i >= 0; i--) { const id = kern[i].left + '\u0000' + kern[i].right; if (seen.has(id)) kern.splice(i, 1); else seen.set(id, 1); }
  return n;
}
function renameInline(cell) {
  const side = cell.dataset.grp[0], old = cell.dataset.grp.slice(1); cell.innerHTML = '<input class="kwRen" value="' + esc(old) + '" spellcheck="false" style="width:120px">'; const inp = cell.querySelector('input'); inp.focus(); inp.select();
  let done = false; const fin = (ok) => { if (done) return; done = true; if (ok) { try { const n = renameKerningGroup(app.font, side, old, inp.value); if (n || inp.value.trim() !== old) toast('Group @' + old + ' renamed (' + n + ' glyph' + (n === 1 ? '' : 's') + ').', 'ok', 2500); } catch (e) { toast(e.message, 'warn', 3500); } } render(); };
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); fin(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fin(false); } }; inp.onblur = () => fin(true);
}
