// Ductus – Hinting: Ghost Hints (ein Punkt an Ober- oder Unterkante), View › Show Hints, Fenster „Hinting Preview“
// (Wasserfall und vergrößerte Pixel der exportierten Schrift, mit und ohne Hints, so wie der Browser bzw. Windows sie rastert).
import { ttfaAvailable, ttfaRun } from './ttfautohint.js';
import { app, curTab, activeGlyphName, activeLayer, editLayer, cmd, toast, saveSettings, changed, hooks } from './app.js';
import { exportFonts } from './io.js';
import { dialog, selNodes } from './main.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isEdit = () => curTab().type === 'edit';

// ---- Anzeige der PostScript-Hints wie Glyphs (Handbuch): waagrechte Hints gelb, senkrechte grün, Ghost Hints blau;
// jeder Hint hat ein graues Zahlen-Etikett (Ursprung und Breite, bei Ghost Hints Position und Pfeil) – Klick darauf wählt (hinttool.js).
// Ein Hint hängt an Knoten (o/t = [Pfad, Punkt]) oder hat freie Werte h.free = [Position, Breite] (Ghost: [Position]).
const ptOf = (L, r) => r && L.paths[r[0]] && L.paths[r[0]].pts[r[1]];
export function hintGeom(L, h) {
  if (h.free) return h.ghost ? { pos: +h.free[0] || 0 } : { pos: +h.free[0] || 0, w: +h.free[1] || 0 };
  const ax = h.h ? 1 : 0; const a = ptOf(L, h.o); if (!a) return null; if (h.ghost) return { pos: a.a[1] };
  const b = ptOf(L, h.t); if (!b) return null; return { pos: a.a[ax], w: b.a[ax] - a.a[ax] };
}
export const isPS = (h) => h && !h.raw && !h.tt;
const r1 = (v) => Math.round(v * 10) / 10;
export function hintLabel(h, g) { return h.ghost ? r1(g.pos) + ' ' + (h.ghost === 'top' ? '↑' : '↓') : r1(g.pos) + ' ' + r1(g.w); }
/* Etiketten in Weltkoordinaten (für Zeichnen und Treffer): waagrecht/Ghost links neben der Glyphe, senkrecht über der Oberlänge
   (unter der Glyphe liegt bei Ductus das Info-Feld); überlappende rücken zur Seite */
export function hintBadges(L, s, desc, asc) {
  const out = []; const H = 14 / s, gap = 4 / s, wOf = (t) => (t.length * 6 + 10) / s;
  const left = [], below = [];
  (L.hints || []).forEach((h, k) => { if (!isPS(h)) return; const g = hintGeom(L, h); if (!g) return; const text = hintLabel(h, g); const w = wOf(text);
    if (h.h || h.ghost) left.push({ k, h, g, text, w, c: h.ghost ? g.pos : g.pos + g.w / 2 }); else below.push({ k, h, g, text, w, c: g.pos + g.w / 2 }); });
  left.sort((a, b) => a.c - b.c); const colL = [];
  for (const b of left) { let x1 = -8 / s; for (const o of colL) if (Math.abs(o.c - b.c) < H + gap && o.x0 - gap < x1) x1 = Math.min(x1, o.x0 - gap); const r = { ...b, x0: x1 - b.w, x1, y0: b.c - H / 2, y1: b.c + H / 2 }; colL.push(r); out.push(r); }
  below.sort((a, b) => a.c - b.c); const rowB = [];
  for (const b of below) { let y0 = (asc ?? 800) + 8 / s; for (const o of rowB) if (Math.abs(o.c - b.c) < (o.w + b.w) / 2 + gap && o.y1 + gap > y0) y0 = Math.max(y0, o.y1 + gap); const r = { ...b, x0: b.c - b.w / 2, x1: b.c + b.w / 2, y0, y1: y0 + H }; rowB.push(r); out.push(r); }
  return out;
}
export const HINT_COL = { h: ['rgba(240,196,30,0.20)', 'rgba(196,150,0,0.95)'], v: ['rgba(60,170,90,0.16)', 'rgba(30,140,70,0.95)'], g: ['rgba(47,111,223,0.12)', 'rgba(47,111,223,0.95)'] };
export function drawBadge(ctx, T, b, on) {
  const a = T([b.x0, b.y1]), c = T([b.x1, b.y0]); const x = Math.min(a[0], c[0]), y = Math.min(a[1], c[1]), w = Math.abs(c[0] - a[0]), hh = Math.abs(c[1] - a[1]);
  ctx.fillStyle = on ? '#2f6fdf' : '#e3e8f0'; ctx.strokeStyle = on ? '#2f6fdf' : '#c3ccdb'; ctx.lineWidth = 1; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x + 0.5, y + 0.5, w, hh, 4); else ctx.rect(x + 0.5, y + 0.5, w, hh); ctx.fill(); ctx.stroke();
  ctx.fillStyle = on ? '#fff' : '#3a4356'; ctx.font = '10px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.text, x + w / 2, y + hh / 2 + 0.5);
}
export function drawPSHints(ctx, L, T, width, desc, asc) {
  const s = Math.abs(T([1, 0])[0] - T([0, 0])[0]) || 1; ctx.save();
  (L.hints || []).forEach((h) => { if (!isPS(h)) return; const g = hintGeom(L, h); if (!g) return;
    if (h.ghost) { const [f, st] = HINT_COL.g; const A = T([0, g.pos]), B = T([width, g.pos]); const up = h.ghost === 'top' ? -1 : 1; ctx.fillStyle = f; ctx.fillRect(A[0], Math.min(A[1], A[1] + up * 10), B[0] - A[0], 10); ctx.strokeStyle = st; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.setLineDash([]); return; }
    const [f, st] = h.h ? HINT_COL.h : HINT_COL.v; ctx.fillStyle = f; ctx.strokeStyle = st; ctx.lineWidth = 1;
    if (h.h) { const A = T([0, g.pos]), B = T([width, g.pos + g.w]); ctx.fillRect(A[0], Math.min(A[1], B[1]), B[0] - A[0], Math.abs(B[1] - A[1])); ctx.beginPath(); ctx.moveTo(A[0] - 6, A[1]); ctx.lineTo(A[0], A[1]); ctx.moveTo(A[0] - 6, B[1]); ctx.lineTo(A[0], B[1]); ctx.stroke(); }
    else { const A = T([g.pos, asc]), B = T([g.pos + g.w, desc]); ctx.fillRect(Math.min(A[0], B[0]), A[1], Math.abs(B[0] - A[0]), B[1] - A[1]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(A[0], A[1] - 6); ctx.moveTo(B[0], A[1]); ctx.lineTo(B[0], A[1] - 6); ctx.stroke(); } });
  for (const b of hintBadges(L, s, desc, asc)) drawBadge(ctx, T, b, false);
  ctx.restore();
}
export function drawGhostHints() { /* ersetzt durch drawPSHints */ }

// ---- Ghost Hint (Rechtsklick › Add Ghost Hint): ein Punkt; oben oder unten je nach Lage in der Form ----
function addGhostHint() {
  const sn = selNodes(); if (sn.length !== 1) return toast('Select exactly one point at the top or bottom edge of a shape.', 'warn');
  const L = activeLayer(); const [ci, i] = sn[0]; const P = L.paths[ci]; if (!P) return;
  const ys = P.pts.map((q) => q.a[1]); const y = P.pts[i].a[1], mid = (Math.min(...ys) + Math.max(...ys)) / 2; const top = y >= mid;
  editLayer('Add Ghost Hint', (LL) => { LL.hints = (LL.hints || []).concat([{ h: true, o: [ci, i], ghost: top ? 'top' : 'bottom' }]); });
  toast((top ? 'Top' : 'Bottom') + ' ghost hint added: keeps this edge on the pixel grid without a second edge.', 'ok', 2600);
}
function flipGhost() { editLayer('Flip Ghost Hint', (L) => { for (const h of L.hints || []) if (h.ghost) h.ghost = h.ghost === 'top' ? 'bottom' : 'top'; }); }

// ---- Fenster „Hinting Preview“ ----
// Schrift zweimal exportieren (mit/ohne PostScript-Hints), als Webfont laden und klein rastern.
let fontSeq = 0;
async function loadFace(bytes, fam) { const f = new FontFace(fam, bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes); await f.load(); document.fonts.add(f); return f; }
function sampleText() { const t = curTab(); const n = activeGlyphName(); const ch = (nm) => { const g = app.font.glyph(nm); return g && g.unicode != null ? String.fromCodePoint(g.unicode) : ''; };
  const line = t && t.type === 'edit' ? t.text.filter((x) => x !== '\n').map(ch).join('') : ''; return { line: line || 'Hamburgefonstiv 0123', glyph: n ? ch(n) : '' }; }
async function hintingPreview() {
  const inst = (app.font.project.instances || []).find((x) => x.name === app.master) || null;
  const tt = app.font.project.ttfAutohint && ttfaAvailable(); // TrueType mit ttfautohint (Windows-App), sonst PostScript-Hints
  let A, B; try {
    const I = inst ? [inst] : undefined; const r1 = exportFonts(tt ? { ttf: true, instances: I } : { otf: true, autohint: true, instances: I }); const r0 = exportFonts(tt ? { ttf: true, noHints: true, instances: I } : { otf: true, noHints: true, instances: I });
    const hinted = tt ? await ttfaRun(r1.files[0].data, app.font.project.ttfAutohintOptions || '') : r1.files[0].data;
    const id = ++fontSeq; A = await loadFace(hinted, 'ffHint' + id); B = await loadFace(r0.files[0].data, 'ffNoHint' + id);
  } catch (e) { return toast('Could not build the preview font: ' + e.message, 'err'); }
  const famH = A.family, famN = B.family; const st = sampleText(); const sizes = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36];
  const water = (fam) => sizes.map((s) => '<div class="hpLine"><span class="hpS">' + s + '</span><span style="font-family:\'' + fam + '\';font-size:' + s + 'px">' + esc(st.line) + '</span></div>').join('');
  const body = '<div class="hpTop"><label>Text <input id="hpTxt" value="' + esc(st.line) + '" spellcheck="false"></label><label>Pixel view <input id="hpPx" type="number" min="6" max="48" value="' + (app.settings.hpPx || 12) + '"> px</label></div>' +
    '<div class="hpCols"><div><div class="hpH">With hints</div><div id="hpA" class="hpW">' + water(famH) + '</div></div><div><div class="hpH">Without hints</div><div id="hpB" class="hpW">' + water(famN) + '</div></div></div>' +
    '<div class="hpH" style="margin-top:10px">Pixels (enlarged)</div><div class="hpPix"><canvas id="hpCA" width="300" height="120"></canvas><canvas id="hpCB" width="300" height="120"></canvas></div>' +
    '<p class="ocHint">' + (tt ? 'TrueType instructions from ttfautohint (Window › TrueType Autohint…). The pixels come from this computer’s font renderer; on Windows they show how ClearType/DirectWrite treats the font.' : 'PostScript hints from your stems, alignment zones and manual hints. The pixels come from this computer’s font renderer; on Windows they show how ClearType/DirectWrite treats the font. TrueType autohinting needs the separate ttfautohint program and is not built in.') + '</p>';
  const drawPix = () => {
    const px = Math.max(6, Math.min(48, +($('#hpPx') || {}).value || 12)); app.settings.hpPx = px; const txt = (($('#hpTxt') || {}).value || st.line).slice(0, 12);
    for (const [id, fam] of [['#hpCA', famH], ['#hpCB', famN]]) { const c = $(id); if (!c) continue; const k = Math.max(3, Math.floor(110 / (px * 1.4)));
      const small = document.createElement('canvas'); const ctx = small.getContext('2d'); ctx.font = px + "px '" + fam + "'"; const w = Math.ceil(ctx.measureText(txt).width) + 4, h = Math.ceil(px * 1.4);
      small.width = w; small.height = h; const c2 = small.getContext('2d'); c2.fillStyle = '#fff'; c2.fillRect(0, 0, w, h); c2.fillStyle = '#000'; c2.font = px + "px '" + fam + "'"; c2.textBaseline = 'alphabetic'; c2.fillText(txt, 2, Math.round(px * 1.05));
      c.width = Math.min(560, w * k); c.height = h * k; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, w * k, h * k);
      g.strokeStyle = 'rgba(47,111,223,0.12)'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= w; x++) { g.moveTo(x * k + 0.5, 0); g.lineTo(x * k + 0.5, h * k); } for (let y = 0; y <= h; y++) { g.moveTo(0, y * k + 0.5); g.lineTo(w * k, y * k + 0.5); } g.stroke(); }
  };
  setTimeout(() => { drawPix(); }, 60);
  await dialog('Hinting Preview', body, [{ label: 'Close', primary: true }], { onInput: () => { const v = $('#hpTxt').value; for (const id of ['#hpA', '#hpB']) $(id).querySelectorAll('.hpLine > span:last-child').forEach((s) => { s.textContent = v; }); drawPix(); saveSettings(); } });
  try { document.fonts.delete(A); document.fonts.delete(B); } catch (e) { /* egal */ }
}

/* Handbuch (FT3-129): die Werte eines gewählten Hints stehen im Info-Feld – das Hint-Feld (PS oder TT) nimmt dessen Platz ein, solange ein Hint gewählt ist */
let dockQueued = false;
export function dockHintBox() {
  dockQueued = false; const ib = document.getElementById('infoBox'); const wrap = document.getElementById('editWrap'); if (!wrap) return;
  const box = ['psHintBox', 'ttHint'].map((id) => document.getElementById(id)).find((b) => b && !b.hidden);
  if (!box) { if (ib) ib.classList.remove('hintDocked'); return; }
  box.classList.add('docked'); const wr = wrap.getBoundingClientRect();
  if (ib && !ib.hidden && ib.offsetWidth) { ib.classList.add('hintDocked'); const r = ib.getBoundingClientRect(); box.style.left = Math.round(r.left - wr.left) + 'px'; box.style.top = Math.round(r.top - wr.top) + 'px'; box.style.minWidth = Math.round(r.width) + 'px'; box.style.right = 'auto'; box.style.bottom = 'auto'; }
  else { box.style.left = Math.round(wr.width / 2 - box.offsetWidth / 2) + 'px'; box.style.top = 'auto'; box.style.bottom = '64px'; box.style.right = 'auto'; box.style.minWidth = ''; }
}
const queueDock = () => { if (dockQueued) return; dockQueued = true; requestAnimationFrame(dockHintBox); };
/* Master-Parameter smallCapHeight (Handbuch): bei Kapitälchen (.sc/.smcp/.c2sc oder case smallCaps) steht die Kapitälchenhöhe statt der x-Höhe */
export function smallCapHeightOf(project, m) { if (!m) return NaN; const L = m.customParams || ((project && project.masterParams) || {})[m.name] || []; const c = L.find((x) => x && x.name === 'smallCapHeight' && !x.disabled); return c && c.value !== '' && isFinite(+c.value) ? +c.value : m.smallCapHeight != null && isFinite(+m.smallCapHeight) ? +m.smallCapHeight : NaN; }
export const isSmallCap = (name) => { if (!name) return false; if (/\.(sc|smcp|c2sc)(\.|$)/.test(name)) return true; const st = ((app.font && app.font.project.glyphSettings) || {})[name]; return !!(st && /small/i.test(st.case || '')); };
/* Master-Parameter ascender / capHeight / descender / xHeight mit „Schrift: Wert“ (Handbuch, z. B. „cyrillic: 720“): gilt in der Edit-Ansicht für Glyphen dieser Schrift */
const SCRIPT_KEYS = { ascender: 'Ascender', capHeight: 'Cap Height', descender: 'Descender', xHeight: 'x-Height' };
function scriptMetrics(out, m, n) { if (!m || !n) return out; const P = app.font.project; const L = m.customParams || (P.masterParams || {})[m.name] || []; const own = L.filter((c) => c && !c.disabled && SCRIPT_KEYS[c.name] && /:/.test(String(c.value))); if (!own.length) return out;
  const E = window.__ffExm; const sc = String((E && E.glyphProps ? E.glyphProps(n)('script') : '') || '').toLowerCase(); if (!sc) return out;
  const v = {}; for (const c of own) { const [k, x] = String(c.value).split(':'); if (k.trim().toLowerCase() === sc && isFinite(+x)) v[SCRIPT_KEYS[c.name]] = +x; }
  return out.map((x) => (v[x.label] != null ? { ...x, y: v[x.label] } : x)); }
function smallCapLines() { const prev = hooks.metricLines; hooks.metricLines = (out, m, n) => { out = prev ? prev(out, m, n) : out; out = scriptMetrics(out, m, n); const h = smallCapHeightOf(app.font && app.font.project, m); if (!isFinite(h) || !isSmallCap(n)) return out;
  return out.map((x) => (x.label === 'x-Height' ? { ...x, label: 'Small Cap Height', y: h } : x)); }; window.__ffMetricLines = (n) => { const P = app.font.project; const m = (P.masters || []).find((x) => x.name === app.master) || {}; return hooks.metricLines([{ label: 'Ascender', y: +(m.ascender ?? P.ascender) }, { label: 'Cap Height', y: +(m.capHeight ?? P.capHeight) }, { label: 'x-Height', y: +(m.xHeight ?? P.xHeight) }, { label: 'Descender', y: +(m.descender ?? P.descender) }], m, n); }; }
export function registerHinting() {
  setTimeout(smallCapLines, 0);
  if (typeof window !== 'undefined') { import('./app.js').then((A) => A.onChange && A.onChange(queueDock)); import('./editview.js').then((E) => E.evHooks && E.evHooks.over.push(() => { queueDock(); })); window.addEventListener('resize', queueDock); }
  cmd('showHints', 'View', 'Show Hints', '', () => { app.settings.showHints = app.settings.showHints === false; saveSettings(); changed('view'); }, { checked: () => app.settings.showHints !== false });
  cmd('addGhostHint', 'Path', 'Add Ghost Hint', '', addGhostHint, { enabled: () => isEdit() && selNodes().length === 1, syn: 'hint hinting ghost edge top bottom' });
  cmd('flipGhostHint', 'Path', 'Flip Ghost Hints (top ↔ bottom)', '', flipGhost, { enabled: () => isEdit() && !!activeLayer() && (activeLayer().hints || []).some((h) => h.ghost) });
  cmd('hintingPreview', 'Window', 'Hinting Preview', '', hintingPreview, { syn: 'hinting pixel small sizes rasterize waterfall cleartype' });
  /* Kontextmenü: kein eigener Eintrag mehr – wie Glyphs macht „Add Horizontal Hint“ bei einem Punkt einen Ghost Hint */
}
