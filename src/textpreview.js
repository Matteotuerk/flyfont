// Ductus – Window › Text Preview: floating window with free text, font style (master or instance), size,
// writing direction (context menu: left to right, right to left, vertical), Find/Replace with Insert Pattern,
// and a pin: a pinned window stays in front while you edit, an unpinned one goes behind the font window on the next click there.
import { app, onChange, saveSettings, cmd } from './app.js';
import { namesFromText } from './macro.js';
import { kernValue } from './model.js';
import { tracePath } from './geom.js';
import { masterLocs } from './layers.js';
import { glyphAt } from './vfpreview.js';
import { vertMetrics } from './scripts.js';
import { drawColorGlyph } from './colorfont.js';
import * as GW from '../engine/fontbuilder.js';

let el = null;
const S = () => { const s = (app.settings.textPreview = app.settings.textPreview || { text: 'Hamburgefonstiv', size: 48, master: '', invert: false });
  if (!s.find) s.find = { q: '', r: '', re: false, ci: true }; return s; };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PIN = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M4 1h4l-.6 3.2L9.5 6.5h-7L4.6 4.2z M6 6.5V11" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
const LENS = '<svg width="12" height="12" viewBox="0 0 12 12"><circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M7.6 7.6L11 11" stroke="currentColor" stroke-width="1.4"/></svg>';
// Insert Pattern: placeholders for the search field (turn the search into a pattern search)
export const PATTERNS = [['Any Character', '.'], ['Any Word Character', '\\w'], ['Any Letter', '\\p{L}'], ['Digits', '\\d+'], ['Whitespace', '\\s+'], ['Any Word', '\\w+'], ['Line Break', '\\n'], ['Tab', '\\t'], ['Beginning of Line', '^'], ['End of Line', '$']];

export function toggleTextPreview(force) {
  if (!app.font) return;
  if (!el) build();
  const back = !el.hidden && el.classList.contains('tpBehind');
  if (back && force == null) { front(); return; } // behind the font window: bring it forward instead of closing
  el.hidden = force != null ? !force : !el.hidden; if (!el.hidden) { front(); head(); draw(); }
}
function front() { el.classList.remove('tpBehind'); el.hidden = false; }
function build() {
  el = document.createElement('div'); el.id = 'textPreviewWin'; el.className = 'kfWin tpWin'; el.hidden = true; document.body.appendChild(el);
  const P = app.settings.tpPos; if (P) { el.style.left = Math.min(P.x, innerWidth - 160) + 'px'; el.style.top = Math.min(P.y, innerHeight - 80) + 'px'; el.style.right = 'auto'; }
  el.innerHTML = '<div class="kfHead"><select id="tpMaster" title="Font style"></select><input id="tpSizeN" type="number" min="4" max="999" title="Font size (pt)"><span class="spacer"></span><b>Text Preview</b><span class="spacer"></span>' +
    '<button class="tpIcon" id="tpFindBtn" title="Find and Replace (Ctrl+F)">' + LENS + '</button><button class="tpIcon" id="tpPin" title="Pin: keep the preview in front while editing">' + PIN + '</button><button class="kfX" title="Close">×</button></div>' +
    '<div class="tpBar"><input id="tpSize" type="range" min="8" max="300"><span id="tpSizeV" class="muted"></span><label title="White on black"><input type="checkbox" id="tpInv"> Invert</label></div>' +
    '<div class="tpFind" hidden><input id="tpQ" spellcheck="false" placeholder="Find"><button class="chip" id="tpPat" title="Insert Pattern (Ctrl+Alt+Shift+P)">Insert Pattern ▾</button><input id="tpR" spellcheck="false" placeholder="Replace">' +
    '<label title="Regular expression"><input type="checkbox" id="tpRe"> Regex</label><label><input type="checkbox" id="tpCi"> Ignore Case</label>' +
    '<button class="chip" id="tpNext">Next</button><button class="chip" id="tpRep">Replace</button><button class="chip" id="tpAll">All</button><span id="tpHits" class="muted"></span></div>' +
    '<div class="tpBody"><textarea id="tpText" class="tpArea" spellcheck="false" placeholder="Type or paste text – also whole books"></textarea><canvas id="tpCanvas"></canvas></div><div class="tpGrip" title="Drag to resize"></div>';
  el.addEventListener('mousedown', (e) => { front(); const h = e.target.closest('.kfHead'); const g = e.target.closest('.tpGrip'); if ((!h && !g) || e.target.closest('button,input,select')) return; e.preventDefault(); const r = el.getBoundingClientRect(); const x0 = e.clientX, y0 = e.clientY;
    const mv = (ev) => { if (g) { el.style.width = Math.max(300, r.width + ev.clientX - x0) + 'px'; el.style.height = Math.max(140, r.height + ev.clientY - y0) + 'px'; draw(); return; } el.style.left = Math.max(0, Math.min(innerWidth - 80, r.left + ev.clientX - x0)) + 'px'; el.style.top = Math.max(0, Math.min(innerHeight - 40, r.top + ev.clientY - y0)) + 'px'; el.style.right = 'auto'; };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const rr = el.getBoundingClientRect(); app.settings.tpPos = { x: Math.round(rr.left), y: Math.round(rr.top), w: Math.round(rr.width), h: Math.round(rr.height) }; saveSettings(); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up); });
  if (P && P.w) { el.style.width = P.w + 'px'; el.style.height = P.h + 'px'; }
  el.addEventListener('keydown', (e) => { e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); showFind(true); }
    else if ((e.ctrlKey || e.metaKey) && e.altKey && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); patternMenu(el.querySelector('#tpPat')); }
    else if (e.key === 'Enter' && e.target.id === 'tpQ') { e.preventDefault(); findNext(); }
    else if (e.key === 'Escape' && e.target.closest('.tpFind')) showFind(false); });
  el.addEventListener('input', (e) => { const s = S(); const t = e.target;
    if (t.id === 'tpText') s.text = t.value; else if (t.id === 'tpSize' || t.id === 'tpSizeN') { const v = Math.max(4, Math.min(999, +t.value || 0)); if (!v) return; s.size = v; syncSize(); }
    else if (t.id === 'tpQ') { s.find.q = t.value; hits(); return saveSettings(); } else if (t.id === 'tpR') { s.find.r = t.value; return saveSettings(); } else return; saveSettings(); draw(); });
  el.addEventListener('change', (e) => { const s = S(); const t = e.target; if (t.id === 'tpMaster') s.master = t.value; else if (t.id === 'tpInv') s.invert = t.checked;
    else if (t.id === 'tpRe') { s.find.re = t.checked; hits(); } else if (t.id === 'tpCi') { s.find.ci = t.checked; hits(); } else return; saveSettings(); draw(); });
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('kfX')) el.hidden = true;
    else if (b.id === 'tpPin') { const s = S(); s.pinned = !s.pinned; saveSettings(); head(); }
    else if (b.id === 'tpFindBtn') showFind(el.querySelector('.tpFind').hidden);
    else if (b.id === 'tpPat') patternMenu(b);
    else if (b.id === 'tpNext') findNext(); else if (b.id === 'tpRep') replaceOne(); else if (b.id === 'tpAll') replaceAll(); });
  // context menu of the preview: writing direction and layout orientation (like the text field in Glyphs)
  el.addEventListener('contextmenu', (e) => { if (!e.target.closest('.tpBody,#tpText')) return; e.preventDefault(); e.stopPropagation();
    window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: e.clientX, y: e.clientY, where: 'textpreview', items: ['tpLTR', 'tpRTL', '-', 'tpHorizontal', 'tpVertical', '-', 'tpFind', 'tpPattern'] } })); });
  // unpinned: goes behind the font window when you click there
  document.addEventListener('mousedown', (e) => { if (!el || el.hidden || S().pinned || el.contains(e.target) || e.target.closest('#ctxMenu,#menuPop,.dlg,.modal')) return; el.classList.add('tpBehind'); }, true);
  onChange(() => { if (el && !el.hidden) { head(); draw(); } });
}
function syncSize() { const s = S(); el.querySelector('#tpSize').value = s.size; const n = el.querySelector('#tpSizeN'); if (document.activeElement !== n) n.value = s.size; el.querySelector('#tpSizeV').textContent = s.size + ' pt'; }
function head() {
  const s = S(); const ms = app.font.masters; const ins = app.font.project.instances || []; const sel = el.querySelector('#tpMaster');
  const opts = '<option value="">Current Master</option><option value="*">All Masters</option><optgroup label="Masters">' + ms.map((m) => '<option value="' + esc(m) + '">' + esc(app.font.masterLabel(m)) + '</option>').join('') + '</optgroup>' +
    (ins.length ? '<optgroup label="Instances">' + ins.map((x, i) => '<option value="i:' + i + '">' + esc(x.name || 'Instance ' + (i + 1)) + '</option>').join('') + '</optgroup>' : '');
  if (sel.dataset.o !== opts) { sel.innerHTML = opts; sel.dataset.o = opts; }
  const okI = /^i:\d+$/.test(s.master || '') && ins[+s.master.slice(2)];
  sel.value = s.master && (s.master === '*' || ms.includes(s.master) || okI) ? s.master : '';
  const tx = el.querySelector('#tpText'); if (document.activeElement !== tx) tx.value = s.text;
  syncSize(); el.querySelector('#tpInv').checked = !!s.invert;
  el.querySelector('#tpPin').classList.toggle('on', !!s.pinned); el.classList.toggle('tpPinned', !!s.pinned);
  const q = el.querySelector('#tpQ'); if (document.activeElement !== q) q.value = s.find.q; const r = el.querySelector('#tpR'); if (document.activeElement !== r) r.value = s.find.r;
  el.querySelector('#tpRe').checked = !!s.find.re; el.querySelector('#tpCi').checked = s.find.ci !== false;
}

// ---------- Find / Replace ----------
function showFind(on) { if (!el) return; const f = el.querySelector('.tpFind'); f.hidden = !on; if (on) { const q = el.querySelector('#tpQ'); q.focus(); q.select(); hits(); } draw(); }
function rx(global) {
  const f = S().find; if (!f.q) return null; const flags = (global ? 'g' : '') + (f.ci !== false ? 'i' : '') + 'u';
  try { return new RegExp(f.re ? f.q : f.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags + 'm'); } catch (e) { return null; }
}
function hits() { const r = rx(true); const n = r ? (S().text.match(r) || []).length : 0; const h = el.querySelector('#tpHits'); if (h) h.textContent = S().find.q ? (r ? n + ' found' : 'invalid pattern') : ''; return n; }
function findNext() {
  const tx = el.querySelector('#tpText'); const r = rx(true); if (!r) return false; const s = S().text;
  r.lastIndex = tx.selectionEnd || 0; let m = r.exec(s); if (!m) { r.lastIndex = 0; m = r.exec(s); } if (!m) { hits(); return false; }
  tx.focus(); tx.setSelectionRange(m.index, m.index + m[0].length); return true;
}
function replaceOne() {
  const tx = el.querySelector('#tpText'); const s = S(); const r = rx(false); if (!r) return;
  const a = tx.selectionStart, b = tx.selectionEnd; const cur = s.text.slice(a, b);
  const m = cur && cur.match(new RegExp('^(?:' + r.source + ')$', r.flags));
  if (!m) { findNext(); return; }
  const rep = s.find.re ? cur.replace(r, s.find.r) : s.find.r; s.text = s.text.slice(0, a) + rep + s.text.slice(b); tx.value = s.text; tx.setSelectionRange(a + rep.length, a + rep.length);
  saveSettings(); hits(); draw(); findNext();
}
export function replaceAll() {
  const s = S(); const r = rx(true); if (!r) return 0; const n = (s.text.match(r) || []).length;
  s.text = s.find.re ? s.text.replace(r, s.find.r) : s.text.replace(r, () => s.find.r); if (el) { el.querySelector('#tpText').value = s.text; hits(); } saveSettings(); draw(); return n;
}
function patternMenu(b) {
  import('./main.js').then(({ popMenu }) => popMenu(b, PATTERNS.map(([l], i) => 'tpPat' + i)));
}
function insertPattern(i) {
  const q = el.querySelector('#tpQ'); const s = S(); const tok = PATTERNS[i][1];
  const a = q.selectionStart ?? q.value.length, z = q.selectionEnd ?? a; q.value = q.value.slice(0, a) + tok + q.value.slice(z); s.find.q = q.value; s.find.re = true; // patterns are regular expressions
  saveSettings(); head(); showFind(true); q.setSelectionRange(a + tok.length, a + tok.length);
}

// ---------- drawing ----------
/* Quelle der Umrisse: Master oder Instanz (interpoliert) */
function source(font, m) {
  if (/^i:\d+$/.test(m)) { const ins = (font.project.instances || [])[+m.slice(2)]; const locs = ins && masterLocs(ins);
    if (locs) return { label: ins.name || '', w: (n) => (glyphAt(n, locs) || { width: 0 }).width, paths: (n) => (glyphAt(n, locs) || { paths: [] }).paths, kern: (a, b) => kernValue(font, a, b, app.master), vm: (n) => vertMetrics(n, app.master) }; m = app.master; }
  return { label: m, master: m, w: (n) => font.layer(n, m).width, paths: (n) => font.flatPaths(n, m), kern: (a, b) => kernValue(font, a, b, m), vm: (n) => vertMetrics(n, m) };
}
function lineLayout(src, names) { const items = []; let x = 0, prev = null; for (const n of names) { const k = prev ? src.kern(prev, n) : 0; x += k; const w = src.w(n); items.push({ name: n, x, w }); x += w; prev = n; } items.width = x; return items; }
/* Zeilen: Zeilenumbrüche im Text + Umbruch an Wortgrenzen nach Fensterbreite */
function lines(src, names, room, sc, measure) {
  const out = []; let cur = [];
  const flush = () => { out.push(cur); cur = []; };
  const words = []; let w = []; for (const n of names) { if (n === '\n') { words.push(w, '\n'); w = []; continue; } w.push(n); if (n === 'space') { words.push(w); w = []; } } words.push(w);
  for (const wd of words) { if (wd === '\n') { flush(); continue; } const test = cur.concat(wd); if (cur.length && measure(test) * sc > room) flush(); cur = cur.concat(wd); }
  flush(); return out;
}
/* Handbuch TP02: großes, mehrzeiliges Textfeld; der Text wird darin in der Schrift selbst gesetzt (Webfont aus dem gewählten Master/der Instanz, mit Features und Kerning). „All Masters“ zeigt die Masters untereinander auf der Zeichenfläche. */
let face = { key: '', fam: '', busy: false, timer: 0 }; let faceSeq = 0;
function faceSource(m) { const ms = app.font.masters; const ins = app.font.project.instances || [];
  if (/^i:\d+$/.test(m) && ins[+m.slice(2)]) return { key: m, inst: ins[+m.slice(2)] };
  const mn = m && ms.includes(m) ? m : app.master; const M = (app.font.project.masters || []).find((x) => x.name === mn) || {}; return { key: 'm:' + mn, inst: { name: mn, loc: M.loc, ...(M.locs ? { locs: M.locs } : {}) } }; }
function ensureFace(m) {
  const src = faceSource(m); const key = src.key + '|' + app.font.rev; if (face.key === key || face.busy) return; clearTimeout(face.timer);
  face.timer = setTimeout(async () => { face.busy = true; try { const { project, raws } = app.font.toEngine(); const r = GW.buildFont({ ...project, psHinting: false, psStemHints: false }, raws, { instance: src.inst });
      const fam = 'ductusTP' + (++faceSeq); const b = r.otf; const ff = new FontFace(fam, b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b); await ff.load(); document.fonts.add(ff);
      const old = face.fam; face = { ...face, key, fam }; if (old) for (const f of document.fonts) if (f.family === old) document.fonts.delete(f); } catch (e) { console.warn('Text Preview font', e); face.key = key; } face.busy = false; draw(); }, face.fam ? 350 : 0);
}
export function draw() {
  if (!el || el.hidden || !app.font) return;
  { const s0 = S(); const ta = el.querySelector('#tpText'); const cv0 = el.querySelector('#tpCanvas'); const all = s0.master === '*'; el.classList.toggle('tpAll', all);
    if (!all) { ensureFace(s0.master); cv0.style.display = 'none'; ta.style.fontFamily = face.fam ? '"' + face.fam + '", "Adobe Blank"' : 'system-ui'; ta.style.fontSize = s0.size + 'px';
      ta.style.lineHeight = '1.2'; ta.dir = s0.dir === 'rtl' ? 'rtl' : 'ltr'; ta.style.writingMode = s0.vertical ? 'vertical-rl' : ''; ta.classList.toggle('inv', !!s0.invert); return; }
    cv0.style.display = ''; ta.style.fontFamily = ''; ta.style.fontSize = ''; ta.style.writingMode = ''; ta.dir = 'ltr'; ta.classList.remove('inv'); }
  const s = S(); const font = app.font; const p = font.project; const cv = el.querySelector('#tpCanvas'); const body = el.querySelector('.tpBody');
  const W = body.clientWidth, H0 = body.clientHeight; const dpr = window.devicePixelRatio || 1;
  const ms = s.master === '*' ? font.masters : [s.master && (font.masters.includes(s.master) || /^i:\d+$/.test(s.master)) ? s.master : app.master];
  const names = namesFromText(s.text || '').filter((n) => n === '\n' || font.glyph(n));
  const upm = +p.unitsPerEm || +p.upm || 1000; const em = (p.ascender - p.descender) || upm; const sc = s.size / upm; const pad = 10; const vert = !!s.vertical, rtl = !vert && s.dir === 'rtl';
  const blocks = ms.map((m) => { const src = source(font, m);
    const measure = vert ? (ns) => ns.reduce((a, n) => a + src.vm(n).adv, 0) : (ns) => lineLayout(src, ns).width;
    return { src, ls: lines(src, names, (vert ? H0 : W) - 2 * pad - (vert ? 0 : 0), sc, measure) }; });
  const lh = em * sc * 1.15, colW = upm * sc * 1.25, lab = ms.length > 1 ? 16 : 0;
  let H = H0, Wc = W;
  if (vert) { Wc = Math.max(W, pad * 2 + blocks.reduce((a, b) => a + b.ls.length * colW + lab, 0)); H = Math.max(H0, pad * 2 + lab + Math.max(0, ...blocks.map((b) => Math.max(0, ...b.ls.map((ln) => ln.reduce((a, n) => a + b.src.vm(n).adv, 0))))) * sc); }
  else H = Math.max(H0, pad * 2 + blocks.reduce((a, b) => a + b.ls.length * lh + lab, 0));
  cv.width = Wc * dpr; cv.height = H * dpr; cv.style.width = Wc + 'px'; cv.style.height = H + 'px';
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = s.invert ? '#17171a' : '#fff'; ctx.fillRect(0, 0, Wc, H);
  const ink = s.invert ? '#fff' : '#17171a', labC = s.invert ? '#9fb6dc' : '#6c7a92';
  if (vert) { // columns from right to left, glyphs from top to bottom
    let x = Wc - pad;
    for (const b of blocks) {
      if (lab) { ctx.fillStyle = labC; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(b.src.label, x, pad + 11); ctx.textAlign = 'left'; }
      const y0 = pad + lab;
      for (const ln of b.ls) { const cx = x - colW; let top = 0; ctx.beginPath();
        for (const n of ln) { const vm = b.src.vm(n); const w = b.src.w(n); const ox = cx + (upm * sc - w * sc) / 2 + (colW - upm * sc) / 2; const base = y0 + (top + p.ascender - vm.vo) * sc;
          const T = (q) => [ox + q[0] * sc, base - q[1] * sc]; if (!(b.src.master && !s.invert && drawColorGlyph(ctx, font, n, b.src.master, T, tracePath))) { ctx.beginPath(); for (const P of b.src.paths(n)) tracePath(ctx, P, T); ctx.fillStyle = ink; ctx.fill('nonzero'); } top += vm.adv; }
        x -= colW; }
      x -= 6;
    }
    return;
  }
  let y = pad;
  for (const b of blocks) {
    if (lab) { ctx.fillStyle = labC; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = rtl ? 'right' : 'left'; ctx.fillText(b.src.label, rtl ? W - pad : pad, y + 11); ctx.textAlign = 'left'; y += lab; }
    for (const ln of b.ls) { const items = lineLayout(b.src, rtl ? ln.slice().reverse() : ln); const base = y + p.ascender * sc * 1.05; const x0 = rtl ? W - pad - items.width * sc : pad;
      const col = new Set(); if (b.src.master && !s.invert) for (const it of items) if (drawColorGlyph(ctx, font, it.name, b.src.master, (q) => [x0 + (q[0] + it.x) * sc, base - q[1] * sc], tracePath)) col.add(it); /* Farbschrift farbig */
      ctx.beginPath(); for (const it of items) { if (col.has(it)) continue; for (const P of b.src.paths(it.name)) tracePath(ctx, P, (q) => [x0 + (q[0] + it.x) * sc, base - q[1] * sc]); }
      ctx.fillStyle = ink; ctx.fill('nonzero'); y += lh; }
  }
}

export function registerTextPreviewCmds() {
  const on = () => !!el && !el.hidden; const set = (f) => () => { f(S()); saveSettings(); head(); draw(); };
  cmd('tpLTR', '', 'Left to Right', '', set((s) => { s.dir = 'ltr'; }), { enabled: on, checked: () => S().dir !== 'rtl' });
  cmd('tpRTL', '', 'Right to Left', '', set((s) => { s.dir = 'rtl'; }), { enabled: on, checked: () => S().dir === 'rtl' });
  cmd('tpHorizontal', '', 'Layout Orientation: Horizontal', '', set((s) => { s.vertical = false; }), { enabled: on, checked: () => !S().vertical });
  cmd('tpVertical', '', 'Layout Orientation: Vertical', '', set((s) => { s.vertical = true; }), { enabled: on, checked: () => !!S().vertical });
  cmd('tpFind', '', 'Find and Replace…', 'Ctrl+F', () => showFind(true), { enabled: on });
  cmd('tpPattern', '', 'Insert Pattern…', 'Ctrl+Alt+Shift+P', () => { showFind(true); patternMenu(el.querySelector('#tpPat')); }, { enabled: on });
  PATTERNS.forEach(([l], i) => cmd('tpPat' + i, '', l, '', () => insertPattern(i), { enabled: on }));
}
