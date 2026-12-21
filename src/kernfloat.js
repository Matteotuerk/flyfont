// Ductus – Window › Kerning wie in Glyphs: kleines schwebendes Fenster neben dem Text, nicht blockierend.
// Suchfeld, Baum nach linker Seite (Gruppen @ fett blau, Glyphen oliv), das Paar am Text-Cursor ist markiert
// und läuft beim Weiterkernen mit. Unten „n Pairs“ und ein Zahnrad-Menü (Tabelle, Clean Up, Compress …).
import { app, onChange, curTab, editFont, toast, saveSettings } from './app.js';
import { nameAt } from './textline.js';
import { findEntry } from './kerning.js';
import { openKerningWindow, cleanUpKerning, compressKerning } from './kernwin.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let el = null, q = '', closedL = new Set(), raf = 0;
const K = () => app.font.project.kerning || (app.font.project.kerning = []);
const val = (k) => +(k.mv && k.mv[app.master] != null ? k.mv[app.master] : k.value) || 0;
// Paar am Cursor: im Text-Werkzeug links/rechts vom Cursor, sonst aktive Glyphe und die nächste
export function cursorPair() {
  const t = curTab(); if (!t || t.type !== 'edit') return null; const c = app.tool === 'text' ? t.cursor ?? 0 : (t.active ?? 0) + 1;
  const a = nameAt(t, c - 1), b = nameAt(t, c); return a && b && a !== '\n' && b !== '\n' ? [a, b] : null;
}
const matches = (side) => { if (!q) return true; const s = q.toLowerCase(); if (side.toLowerCase().includes(s)) return true; if (side[0] === '@') { const g = side.slice(1); return app.font.glyphs.some((x) => (x.leftGroup === g || x.rightGroup === g) && x.name.toLowerCase() === s); } return false; };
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
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur(); } if (e.key === 'Enter' && e.target.dataset.kv != null) e.target.blur(); });
  el.addEventListener('input', (e) => { if (e.target.id === 'kfQ') { q = e.target.value; const pos = e.target.selectionStart; render(); const n = el.querySelector('#kfQ'); n.focus(); n.setSelectionRange(pos, pos); } });
  el.addEventListener('change', (e) => { const t = e.target; if (t.dataset.kv == null) return; const k = K()[+t.dataset.kv]; if (!k) return; const v = Math.round(+t.value || 0);
    editFont('Kerning', () => { k.mv = k.mv || {}; k.mv[app.master] = v; if (app.master === app.font.masters[0]) k.value = v; }); });
  el.addEventListener('click', (e) => { const T = e.target;
    if (T.closest('.kfX')) { el.hidden = true; return; }
    const tw = T.closest('[data-tw]'); if (tw) { const l = tw.dataset.tw; if (closedL.has(l)) closedL.delete(l); else closedL.add(l); render(); return; }
    const d = T.closest('[data-kdel]'); if (d) { const i = +d.dataset.kdel; editFont('Kerning', () => { K().splice(i, 1); }); return; }
    if (T.closest('.kfGear')) { gearMenu(T.closest('.kfGear')); return; } });
  onChange(() => { if (!el || el.hidden) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render(false)); });
}
function gearMenu(btn) {
  let m = document.getElementById('kfMenu'); if (m) { m.remove(); return; }
  m = document.createElement('div'); m.id = 'kfMenu'; m.className = 'feaPop'; const r = btn.getBoundingClientRect(); m.style.left = Math.max(8, r.right - 200) + 'px'; m.style.top = (r.top - 8 - 5 * 28) + 'px';
  m.innerHTML = '<button data-g="table">Table View…</button><button data-g="expand">Expand All</button><button data-g="collapse">Collapse All</button><button data-g="clean">Clean Up</button><button data-g="compress">Compress</button>'; document.body.appendChild(m);
  m.onmousedown = (e) => { const g = e.target.dataset.g; if (!g) return; e.preventDefault(); m.remove();
    if (g === 'table') openKerningWindow();
    else if (g === 'expand') { closedL.clear(); render(true); } else if (g === 'collapse') { closedL = new Set(K().map((k) => k.left)); render(true); }
    else if (g === 'clean') { let n = 0; editFont('Clean Up Kerning', () => { const r2 = cleanUpKerning(K(), app.font); app.font.project.kerning = r2.out; n = r2.removed; }); toast(n ? n + ' pair(s) removed.' : 'Nothing to clean up.', 'ok'); }
    else if (g === 'compress') { let c = 0; editFont('Compress Kerning', () => { const r2 = compressKerning(K(), app.font); app.font.project.kerning = r2.out; c = r2.conv; }); toast(c + ' pair(s) turned into group kerning.', 'ok'); } };
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
}
function render(scroll) {
  if (!el || el.hidden) return; if (document.activeElement && el.contains(document.activeElement) && document.activeElement.dataset.kv != null) return; // nicht unter dem Tippen neu zeichnen
  const all = K(); const pr = cursorPair(); const cur = pr ? findEntry(pr[0], pr[1]) : null;
  const byL = new Map(); all.forEach((k, i) => { if (!matches(k.left) && !matches(k.right)) return; if (!byL.has(k.left)) byL.set(k.left, []); byL.get(k.left).push({ k, i }); });
  const lefts = [...byL.keys()].sort(cmpSide); let n = 0;
  const side = (s) => '<span class="' + (s[0] === '@' ? 'kfG' : 'kfN') + '">' + esc(s) + '</span>';
  const body = lefts.map((l) => { const items = byL.get(l).sort((a, b) => cmpSide(a.k.right, b.k.right)); n += items.length; const open = !closedL.has(l) || (cur && cur.left === l);
    return '<div class="kfL' + (cur && cur.left === l ? ' cur' : '') + '"><button class="kfTw" data-tw="' + esc(l) + '">' + (open ? '▼' : '▶') + '</button>' + side(l) + '<span class="muted">' + items.length + '</span></div>' +
      (open ? items.map(({ k, i }) => '<div class="kfR' + (k === cur ? ' on' : '') + '" data-row="' + i + '">' + side(k.right) + '<input data-kv="' + i + '" value="' + val(k) + '" inputmode="numeric"><button class="kfDel" data-kdel="' + i + '" title="Delete pair">×</button></div>').join('') : ''); }).join('');
  el.innerHTML = '<div class="kfHead"><b>Kerning</b><span class="muted">' + esc(app.master) + '</span><span class="spacer"></span><button class="kfX" title="Close">×</button></div>' +
    '<div class="kfSearch"><input id="kfQ" placeholder="Search glyph or @group" value="' + esc(q) + '" spellcheck="false"></div>' +
    '<div class="kfList">' + (body || '<div class="hint" style="padding:10px">No kerning pairs' + (q ? ' match.' : ' yet. Text tool: put the cursor between two glyphs and press Ctrl+Alt+← / →.') + '</div>') + '</div>' +
    '<div class="kfFoot"><span>' + n + (n === 1 ? ' Pair' : ' Pairs') + (pr && !cur ? ' · <i>' + esc(pr[0]) + ' ' + esc(pr[1]) + ': no pair</i>' : '') + '</span><span class="spacer"></span><button class="kfGear" title="More"><svg viewBox="0 0 16 16" width="13" height="13"><path fill="currentColor" d="M6.6 1h2.8l.4 1.9 1.3.6 1.7-1 2 2-1 1.7.6 1.3 1.9.4v2.8l-1.9.4-.6 1.3 1 1.7-2 2-1.7-1-1.3.6-.4 1.9H6.6l-.4-1.9-1.3-.6-1.7 1-2-2 1-1.7-.6-1.3L0 9.4V6.6l1.9-.4.6-1.3-1-1.7 2-2 1.7 1 1.3-.6zM8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z"/></svg></button></div>';
  const on = el.querySelector('.kfR.on'); if (on) { const L = el.querySelector('.kfList'); const t = on.offsetTop - L.offsetTop; if (t < L.scrollTop || t > L.scrollTop + L.clientHeight - 24) L.scrollTop = t - L.clientHeight / 2; }
}
