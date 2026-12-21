// Ductus – Window › Text Preview: schwebendes Fenster mit freiem Text, Größe und Master-Auswahl (wie Glyphs), aktualisiert sich bei jeder Änderung
import { app, onChange, saveSettings } from './app.js';
import { namesFromText } from './macro.js';
import { proofLayout } from './proofs.js';
import { tracePath } from './geom.js';

let el = null;
const S = () => (app.settings.textPreview = app.settings.textPreview || { text: 'Hamburgefonstiv', size: 48, master: '', invert: false });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function toggleTextPreview(force) {
  if (!app.font) return;
  if (!el) build();
  el.hidden = force != null ? !force : !el.hidden; if (!el.hidden) { head(); draw(); }
}
function build() {
  el = document.createElement('div'); el.id = 'textPreviewWin'; el.className = 'kfWin tpWin'; el.hidden = true; document.body.appendChild(el);
  const P = app.settings.tpPos; if (P) { el.style.left = Math.min(P.x, innerWidth - 160) + 'px'; el.style.top = Math.min(P.y, innerHeight - 80) + 'px'; el.style.right = 'auto'; }
  el.innerHTML = '<div class="kfHead"><b>Text Preview</b><span class="spacer"></span><button class="kfX" title="Close">×</button></div>' +
    '<div class="tpBar"><input id="tpText" spellcheck="false" placeholder="Text, /glyphname"><select id="tpMaster"></select><input id="tpSize" type="range" min="8" max="300"><span id="tpSizeV" class="muted"></span><label title="White on black"><input type="checkbox" id="tpInv"> Invert</label></div>' +
    '<div class="tpBody"><canvas id="tpCanvas"></canvas></div><div class="tpGrip" title="Drag to resize"></div>';
  el.addEventListener('mousedown', (e) => { const h = e.target.closest('.kfHead'); const g = e.target.closest('.tpGrip'); if ((!h && !g) || e.target.closest('button,input,select')) return; e.preventDefault(); const r = el.getBoundingClientRect(); const x0 = e.clientX, y0 = e.clientY;
    const mv = (ev) => { if (g) { el.style.width = Math.max(260, r.width + ev.clientX - x0) + 'px'; el.style.height = Math.max(140, r.height + ev.clientY - y0) + 'px'; draw(); return; } el.style.left = Math.max(0, Math.min(innerWidth - 80, r.left + ev.clientX - x0)) + 'px'; el.style.top = Math.max(0, Math.min(innerHeight - 40, r.top + ev.clientY - y0)) + 'px'; el.style.right = 'auto'; };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const rr = el.getBoundingClientRect(); app.settings.tpPos = { x: Math.round(rr.left), y: Math.round(rr.top), w: Math.round(rr.width), h: Math.round(rr.height) }; saveSettings(); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up); });
  if (P && P.w) { el.style.width = P.w + 'px'; el.style.height = P.h + 'px'; }
  el.addEventListener('keydown', (e) => e.stopPropagation());
  el.addEventListener('input', (e) => { const s = S(); const t = e.target;
    if (t.id === 'tpText') s.text = t.value; else if (t.id === 'tpSize') { s.size = +t.value; el.querySelector('#tpSizeV').textContent = s.size + ' pt'; } else return; saveSettings(); draw(); });
  el.addEventListener('change', (e) => { const s = S(); const t = e.target; if (t.id === 'tpMaster') s.master = t.value; else if (t.id === 'tpInv') s.invert = t.checked; else return; saveSettings(); draw(); });
  el.addEventListener('click', (e) => { if (e.target.closest('.kfX')) el.hidden = true; });
  onChange(() => { if (el && !el.hidden) { head(); draw(); } });
}
function head() {
  const s = S(); const ms = app.font.masters; const sel = el.querySelector('#tpMaster');
  const opts = '<option value="">Current Master</option><option value="*">All Masters</option>' + ms.map((m) => '<option value="' + esc(m) + '">' + esc(m) + '</option>').join('');
  if (sel.dataset.o !== opts) { sel.innerHTML = opts; sel.dataset.o = opts; }
  sel.value = s.master && (s.master === '*' || ms.includes(s.master)) ? s.master : '';
  const tx = el.querySelector('#tpText'); if (document.activeElement !== tx) tx.value = s.text;
  el.querySelector('#tpSize').value = s.size; el.querySelector('#tpSizeV').textContent = s.size + ' pt'; el.querySelector('#tpInv').checked = !!s.invert;
}
/* Zeilen: Zeilenumbrüche im Text + Umbruch an Wortgrenzen nach Fensterbreite */
function lines(font, names, master, room, sc) {
  const out = []; let cur = [];
  const flush = () => { out.push(cur); cur = []; };
  const words = []; let w = []; for (const n of names) { if (n === '\n') { words.push(w, '\n'); w = []; continue; } w.push(n); if (n === 'space') { words.push(w); w = []; } } words.push(w);
  for (const wd of words) { if (wd === '\n') { flush(); continue; } const test = cur.concat(wd); if (cur.length && proofLayout(font, test, master).width * sc > room) flush(); cur = cur.concat(wd); }
  flush(); return out;
}
export function draw() {
  if (!el || el.hidden || !app.font) return;
  const s = S(); const font = app.font; const p = font.project; const cv = el.querySelector('#tpCanvas'); const body = el.querySelector('.tpBody');
  const W = body.clientWidth, H0 = body.clientHeight; const dpr = window.devicePixelRatio || 1;
  const ms = s.master === '*' ? font.masters : [s.master && font.masters.includes(s.master) ? s.master : app.master];
  const names = namesFromText(s.text || '').filter((n) => n === '\n' || font.glyph(n));
  const upm = (p.ascender - p.descender) || 1000; const sc = s.size / (+p.unitsPerEm || +p.upm || 1000); const lh = upm * sc * 1.15; const pad = 10;
  const blocks = ms.map((m) => ({ m, ls: lines(font, names, m, W - 2 * pad, sc) }));
  const H = Math.max(H0, pad * 2 + blocks.reduce((a, b) => a + b.ls.length * lh + (ms.length > 1 ? 16 : 0), 0));
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = s.invert ? '#17171a' : '#fff'; ctx.fillRect(0, 0, W, H);
  let y = pad;
  for (const b of blocks) {
    if (ms.length > 1) { ctx.fillStyle = s.invert ? '#9fb6dc' : '#6c7a92'; ctx.font = '11px system-ui, sans-serif'; ctx.fillText(b.m, pad, y + 11); y += 16; }
    for (const ln of b.ls) { const items = proofLayout(font, ln, b.m); const base = y + p.ascender * sc * 1.05;
      ctx.beginPath(); for (const it of items) for (const P of font.flatPaths(it.name, b.m)) tracePath(ctx, P, (q) => [pad + (q[0] + it.x) * sc, base - q[1] * sc]);
      ctx.fillStyle = s.invert ? '#fff' : '#17171a'; ctx.fill('nonzero'); y += lh; }
  }
}
