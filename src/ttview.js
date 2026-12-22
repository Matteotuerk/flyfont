// Ductus – TrueType-Ansicht in der Edit-Ansicht (wie das Pixelraster des TT-Instructors in Glyphs):
// Pixel der aktiven Glyphe bei einer Pixelgröße (ppem) über der Zeichnung, Modus Schwarzweiß / Graustufen / ClearType
// (farbige Subpixel), Wasserfall 8–40 px am rechten Rand, Leiste „px ▲▼ / Modus“ unten. Mit eingeschaltetem
// ttfautohint (Windows-App) kommen die Pixel aus der gehinteten Schrift, sonst aus dem ungehinteten Umriss.
import { drawTTHints, ttUI, parseSimple, structMap, ttPaths, glyphPoints, structMapAny } from './ttinstruct.js';
import { compMatrix, transformPath } from './model.js';
import { readTables } from '../engine/fontbuilder.js';
import * as opentype from 'opentype.js';
import { ttContext } from './ttzones.js';
import { simulateHints } from './ttsim.js';
import { vfLoc, glyphAt } from './vfpreview.js';
import { masterLocs } from './layers.js';
import { app, curTab, activeLayer, activeGlyphName, changed, onChange, cmd, saveSettings, toast, commands, cmdById } from './app.js';
import { evHooks } from './editview.js';
import { exportFonts } from './io.js';
import { ttfaAvailable, ttfaRun } from './ttfautohint.js';

const $ = (s) => document.querySelector(s);
const st = () => (app.settings.ttView = Object.assign({ on: false, ppem: 16, mode: 'gray' }, app.settings.ttView || {}));
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MODES = [['gray', 'Grayscale'], ['cleartype', 'ClearType'], ['directwrite', 'DirectWrite'], ['bw', 'Black & White']]; /* wie Glyphs: Grayscale, ClearType, DirectWrite (FT3-154); Schwarzweiß als Ductus-Zusatz am Ende */
const subOf = (mode) => (mode === 'cleartype' || mode === 'directwrite' ? 3 : 1); const isSub = (mode) => subOf(mode) === 3;

// ---- Rasterisieren: Umriss (Einheiten) → Deckung je Pixel bzw. Subpixel ----
function rasterOutline(paths, width, ppem, upm, sub) {
  const s = ppem / upm; const asc = Math.ceil((+app.font.project.ascender || upm * 0.8) * s) + 2, desc = Math.ceil(-(+app.font.project.descender || -upm * 0.2) * s) + 2;
  let xMin = 0, xMax = width; for (const P of paths) for (const q of P.pts) { xMin = Math.min(xMin, q.a[0], q.l[0], q.r[0]); xMax = Math.max(xMax, q.a[0], q.l[0], q.r[0]); }
  const px0 = Math.floor(xMin * s) - 1, pw = Math.ceil(xMax * s) - px0 + 2, ph = asc + desc;
  const c = document.createElement('canvas'); c.width = pw * sub; c.height = ph; const g = c.getContext('2d');
  g.setTransform(s * sub, 0, 0, -s, -px0 * sub, asc); g.beginPath();
  for (const P of paths) { if (!P.pts.length || P.closed === false) continue; const n = P.pts.length; g.moveTo(P.pts[0].a[0], P.pts[0].a[1]);
    for (let i = 1; i <= n; i++) { const A = P.pts[i - 1], B = P.pts[i % n]; g.bezierCurveTo(A.r[0], A.r[1], B.l[0], B.l[1], B.a[0], B.a[1]); } g.closePath(); }
  g.fillStyle = '#000'; g.fill('nonzero');
  const d = g.getImageData(0, 0, c.width, c.height).data; const cov = new Float32Array(c.width * c.height); for (let i = 0; i < cov.length; i++) cov[i] = d[i * 4 + 3] / 255;
  return { cov, w: pw, h: ph, sub, px0, asc };
}
// gehintete Schrift (ttfautohint) für Glyphen mit Unicode: das System rendert die Pixel
let hinted = { key: null, face: null, busy: false };
async function ensureHinted() {
  const p = app.font.project; if (!(p.ttfAutohint && ttfaAvailable())) return null; const key = app.font.rev + '|' + app.master + '|' + (p.ttfAutohintOptions || '') + '|' + Math.floor(Date.now() / 4000); // beim Bearbeiten höchstens alle 4 s neu
  if (hinted.key === key || hinted.busy) return hinted.face; hinted.busy = true;
  try { const inst = (p.instances || []).find((x) => x.name === app.master); const r = exportFonts({ ttf: true, instances: inst ? [inst] : undefined }); const h = await ttfaRun(r.files[0].data, p.ttfAutohintOptions || '');
    const fam = 'ffTT' + Date.now(); const ff = new FontFace(fam, h); await ff.load(); document.fonts.add(ff); hinted = { key, face: fam, busy: false }; changed('view'); return fam; }
  catch (e) { hinted.busy = false; return null; }
}
function rasterHinted(fam, ch, ppem, upm, width, sub) {
  const s = ppem / upm; const asc = Math.ceil((+app.font.project.ascender || upm * 0.8) * s) + 2, desc = Math.ceil(-(+app.font.project.descender || -upm * 0.2) * s) + 2;
  const pw = Math.ceil(width * s) + 4, ph = asc + desc; const c = document.createElement('canvas'); c.width = pw * sub; c.height = ph; const g = c.getContext('2d');
  g.setTransform(sub, 0, 0, 1, 0, 0); g.font = ppem + "px '" + fam + "'"; g.textBaseline = 'alphabetic'; g.fillStyle = '#000'; g.fillText(ch, 1, asc);
  const d = g.getImageData(0, 0, c.width, c.height).data; const cov = new Float32Array(c.width * c.height); for (let i = 0; i < cov.length; i++) cov[i] = d[i * 4 + 3] / 255;
  return { cov, w: pw, h: ph, sub, px0: -1, asc };
}
/* hb TrueType Instructor: gewählte Instanz (Popup unten links). Weicht sie vom Master ab, zeigt der Instructor
   blau ihren Umriss vor dem Hinting, rot nach dem Hinting, und die Pixel gehören zur Instanz. */
export function ttInstLoc() {
  if (app.tool !== 'ttinstr') return null; const l = vfLoc(); if (!l) return null; const m = app.font.project.masters.find((x) => x.name === app.master);
  const ml = m ? masterLocs(m) : null; return ml && ml.every((v, i) => Math.abs(v - l[i]) < 1e-6) ? null : l;
}
function instHinted(name, ppem, loc) {
  const L = app.font.layer(name, app.master); const G = glyphAt(name, loc); if (!L || !G) return null; if (!(L.hints || []).some((h) => h.tt)) return null;
  const upm = +app.font.project.unitsPerEm || 1000; const ctx = ttContext(app.master); return simulateHints(G.paths.map((P) => ({ ...P, pts: P.pts.map((q) => ({ ...q, a: q.a.slice(), l: q.l.slice(), r: q.r.slice() })) })), L.hints, ppem, upm, ctx.stemVal, ctx);
}
const cache = new Map();
export function rasterFor(name, ppem, mode) {
  const L = app.font.layer(name, app.master); if (!L) return null; const upm = +app.font.project.unitsPerEm || 1000;
  { const il = ttInstLoc(); if (il) { const G = glyphAt(name, il); if (G) { const sub = subOf(mode); const key = ['inst', name, il.join(','), ppem, sub, app.font.rev, JSON.stringify(L.hints || null)].join('|'); if (cache.has(key)) return cache.get(key);
    const hp = instHinted(name, ppem, il); const r = rasterOutline(hp || G.paths, G.width, ppem, upm, sub); r.hinted = hp ? 'manual' : false; cache.set(key, r); return r; } } }
  let paths = app.font.flatPaths(name, app.master); const sub = subOf(mode);
  const g = app.font.glyph(name); const fam = hinted.face && g && g.unicode != null ? hinted.face : null;
  const man = !fam && ((L.hints || []).some((h) => h.tt) || (L.components || []).length > 0); // eigene TT-Anweisungen: Pixel aus dem gehinteten Umriss
  const key = [name, app.master, ppem, sub, fam || '', man ? JSON.stringify(L.hints) + (L.components || []).map((c) => JSON.stringify((app.font.layer(c.ref, app.master) || {}).hints || null) + JSON.stringify([c.x, c.y])).join('') : '', L.width, JSON.stringify(paths.map((P) => P.pts.map((q) => q.a.concat(q.l, q.r))))].join('|');
  if (cache.has(key)) return cache.get(key); if (cache.size > 300) cache.clear();
  let hp = null; if (man) { hp = hintedPaths(name, ppem); if (hp) paths = hp; }
  const r = fam ? rasterHinted(fam, String.fromCodePoint(g.unicode), ppem, upm, L.width, sub) : rasterOutline(paths, L.width, ppem, upm, sub); r.hinted = fam ? 'ttfa' : man && hp ? 'manual' : false; cache.set(key, r); return r;
}
// gehinteter Umriss aus den eigenen TT-Anweisungen. Zusammengesetzte Glyphen wie im Rasterer: erst die Komponenten
// mit ihren eigenen Anweisungen, Versatz aufs Pixelraster gerundet (ROUND_XY_TO_GRID), dann die Anweisungen der Glyphe selbst.
export function hintedPaths(name, ppem, depth = 0) {
  const L = app.font.layer(name, app.master); if (!L) return null; const has = (L.hints || []).some((h) => h.tt); const upm = +app.font.project.unitsPerEm || 1000;
  const comps = L.components || []; const subH = depth < 6 ? comps.map((c) => hintedPaths(c.ref, ppem, depth + 1)) : [];
  if (!has && !subH.some(Boolean)) return null;
  const px = upm / ppem; const TP = comps.length ? L.paths.slice() : L.paths;
  comps.forEach((c, i) => { const t = compMatrix(c); const plain = Math.abs(t[0] - 1) < 1e-6 && Math.abs(t[3] - 1) < 1e-6 && !t[1] && !t[2]; if (plain) { t[4] = Math.round(t[4] / px) * px; t[5] = Math.round(t[5] / px) * px; }
    const sub = subH[i] || app.font.flatPaths(c.ref, app.master); for (const P of sub) TP.push(transformPath(P, t)); });
  if (!has) return TP;
  const ctx = ttContext(app.master); ctx.gname = name; const own = simulateHints(TP, L.hints, ppem, upm, ctx.stemVal, ctx); if (!own) return null;
  return comps.length ? own : own.concat(app.font.flatPaths(name, app.master).filter((P) => !L.paths.includes(P)));
}
// Farbe eines Pixels (Index x,y) je Modus
function pixel(r, x, y, mode) {
  if (!isSub(mode)) { const v = r.cov[y * r.w + x]; return mode === 'bw' ? (v >= 0.5 ? [0, 0, 0, 1] : null) : v > 0.02 ? [0, 0, 0, v] : null; }
  const row = y * r.w * 3; const at = (k) => { const i = x * 3 + k; return i >= 0 && i < r.w * 3 ? r.cov[row + i] : 0; };
  // einfacher Filter über Nachbar-Subpixel (wie ClearType), Rot links, Blau rechts
  const f = mode === 'directwrite' ? (k) => (at(k - 2) + 2 * at(k - 1) + 3 * at(k) + 2 * at(k + 1) + at(k + 2)) / 9 : (k) => 0.25 * at(k - 1) + 0.5 * at(k) + 0.25 * at(k + 1); /* DirectWrite: weicher gefiltert */ const R = f(0), G = f(1), B = f(2); if (R + G + B < 0.03) return null;
  return [Math.round(255 * (1 - R)), Math.round(255 * (1 - G)), Math.round(255 * (1 - B)), 1];
}
export function drawTTView(ctx, name, width, T) {
  const S = st(); const tool = app.tool === 'ttinstr'; ttUI.dir = tool ? S.dir !== 'x' : null; if (!tool) ttUI.sel = null; if (!(S.on || tool) || !name) return; ensureHinted(); const r = rasterFor(name, S.ppem, S.mode); if (!r) return;
  const upm = +app.font.project.unitsPerEm || 1000; const u = upm / S.ppem; // Einheiten je Pixel
  ctx.save();
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const c = pixel(r, x, y, S.mode); if (!c) continue;
    const ux = (r.px0 + x) * u, uy = (r.asc - y) * u; const A = T([ux, uy]), B = T([ux + u, uy - u]);
    ctx.fillStyle = isSub(S.mode) ? 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.55)' : 'rgba(20,30,60,' + (0.42 * c[3]).toFixed(3) + ')'; ctx.fillRect(A[0], A[1], B[0] - A[0] + 0.5, B[1] - A[1] + 0.5);
  }
  // Pixelraster
  const x0 = r.px0 * u, x1 = (r.px0 + r.w) * u, yT = r.asc * u, yB = (r.asc - r.h) * u; ctx.beginPath(); ctx.strokeStyle = 'rgba(47,111,223,0.16)'; ctx.lineWidth = 1;
  for (let x = 0; x <= r.w; x++) { const a = T([x0 + x * u, yT]), b = T([x0 + x * u, yB]); ctx.moveTo(Math.round(a[0]) + 0.5, a[1]); ctx.lineTo(Math.round(b[0]) + 0.5, b[1]); }
  for (let y = 0; y <= r.h; y++) { const a = T([x0, yT - y * u]), b = T([x1, yT - y * u]); ctx.moveTo(a[0], Math.round(a[1]) + 0.5); ctx.lineTo(b[0], Math.round(b[1]) + 0.5); }
  ctx.stroke(); ctx.restore();
  const AL = activeLayer(); const olOn = app.settings.ttOutlines !== false; /* Handbuch: Show Pixel Preview im Kontextmenü schaltet blauen und roten Umriss (FT3-173) */ if (AL) { if (tool && olOn) drawInstOutline(ctx, name, T); if (r.hinted === 'manual' && olOn) drawHintedOutline(ctx, name, S.ppem, T); drawTTHints(ctx, AL, T); if (app.settings.ttPointIdx) drawPointIdx(ctx, name, AL, T); }
}

// roter gehinteter Umriss (wie im Glyphs-Instructor)
function strokePaths(ctx, paths, T) { ctx.beginPath(); for (const P of paths) { if (!P.pts.length) continue; const n = P.pts.length; let a = T(P.pts[0].a); ctx.moveTo(a[0], a[1]);
    for (let i = 1; i <= (P.closed === false ? n - 1 : n); i++) { const A = P.pts[i - 1], B = P.pts[i % n]; const c1 = T(A.r), c2 = T(B.l), b = T(B.a); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], b[0], b[1]); } if (P.closed !== false) ctx.closePath(); } ctx.stroke(); }
/* blauer Umriss der gewählten Instanz vor dem Hinting (nur wenn sie nicht dem Master entspricht) */
export function drawInstOutline(ctx, name, T) { const il = ttInstLoc(); const G = il && glyphAt(name, il); if (!G) return false; ctx.save(); ctx.strokeStyle = 'rgba(47,111,223,0.9)'; ctx.lineWidth = 1.2; strokePaths(ctx, G.paths, T); ctx.restore(); return true; }
function drawHintedOutline(ctx, name, ppem, T) {
  { const il = ttInstLoc(); if (il) { const hp = instHinted(name, ppem, il); if (hp) { ctx.save(); ctx.strokeStyle = 'rgba(214,40,40,0.9)'; ctx.lineWidth = 1.2; strokePaths(ctx, hp, T); ctx.restore(); } return; } }
  const hp = hintedPaths(name, ppem); if (!hp) return; ctx.save(); ctx.strokeStyle = 'rgba(214,40,40,0.9)'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (const P of hp) { if (!P.pts.length) continue; const n = P.pts.length; let a = T(P.pts[0].a); ctx.moveTo(a[0], a[1]);
    for (let i = 1; i <= (P.closed === false ? n - 1 : n); i++) { const A = P.pts[i - 1], B = P.pts[i % n]; const c1 = T(A.r), c2 = T(B.l), b = T(B.a); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], b[0], b[1]); } if (P.closed !== false) ctx.closePath(); }
  ctx.stroke(); ctx.restore();
}

// ---- Leiste und Wasserfall ----
/* Vorschauliste wie Glyphs (FT3-168/170/171): alle Glyphen des Tabs in jeder Größe 8–80 ppm, Maßstab 1×/2×/4× (Kontextmenü), mit der Maus hoch und runter ziehen */
function tabNames(name) { const t = curTab(); const out = []; if (t && t.type === 'edit') for (const n of t.text || []) { if (n && n !== '\n' && app.font.glyph(n) && !out.includes(n)) out.push(n); if (out.length >= 24) break; } return out.length ? out : name ? [name] : []; }
function waterfallHTML(name) {
  const S = st(); const L = name && app.font.layer(name, app.master); const names = tabNames(name); let h = '<div class="ttwH">' + (hinted.face && app.font.glyph(name) && app.font.glyph(name).unicode != null ? 'ttfautohint' : L && (L.hints || []).some((x) => x.tt) ? 'manual hints' : 'unhinted outline') + '</div>';
  for (let ppem = 8; ppem <= 80; ppem += ppem < 20 ? 1 : ppem < 40 ? 2 : 4) h += '<div class="ttwR' + (ppem === S.ppem ? ' on' : '') + '" data-ttw="' + ppem + '"><span>' + ppem + '</span>' + names.map((n) => '<canvas data-ttc="' + ppem + '" data-ttn="' + esc(n) + '"' + (n === name ? ' class="act"' : '') + '></canvas>').join('') + '</div>';
  return h;
}
function paintWaterfall(name) {
  const S = st(); const z = app.settings.ttwScale || 1; for (const c of document.querySelectorAll('#ttWater canvas[data-ttc]')) {
    const r = rasterFor(c.dataset.ttn || name, +c.dataset.ttc, S.mode); if (!r) continue; c.width = r.w; c.height = r.h; const g = c.getContext('2d'); const im = g.createImageData(r.w, r.h);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const p = pixel(r, x, y, S.mode); const i = (y * r.w + x) * 4; if (!p) { im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = 255; continue; }
      if (isSub(S.mode)) { im.data[i] = p[0]; im.data[i + 1] = p[1]; im.data[i + 2] = p[2]; } else { const v = Math.round(255 * (1 - p[3])); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; } im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); c.style.width = r.w * z + 'px'; c.style.height = r.h * z + 'px'; c.style.imageRendering = z > 1 ? 'pixelated' : '';
  }
}
let lastName = null;
function renderBar() {
  const S = st(); const wrap = $('#editWrap'); if (!wrap) return; let bar = $('#ttBar'), wat = $('#ttWater');
  const tool = app.tool === 'ttinstr'; const show = (S.on || tool) && curTab() && curTab().type === 'edit';
  if (!show) { if (bar) bar.hidden = true; if (wat) wat.hidden = true; const pw = document.getElementById('pvWin'); if (pw) pw.classList.remove('ttIn'); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'ttBar'; bar.className = 'ttBar'; wrap.appendChild(bar);
    bar.addEventListener('click', (e) => { const b = e.target.closest('[data-ttp]'); if (b) setPpem(st().ppem + +b.dataset.ttp); if (e.target.closest('[data-ttx]')) { st().on = false; saveSettings(); changed('view'); } if (e.target.closest('[data-ttd]')) { st().dir = st().dir === 'x' ? 'y' : 'x'; saveSettings(); changed('view'); } });
    bar.addEventListener('change', (e) => { if (e.target.id === 'ttMode') { st().mode = e.target.value; saveSettings(); changed('view'); } if (e.target.id === 'ttPx') setPpem(+e.target.value); }); }
  if (!wat) { wat = document.createElement('div'); wat.id = 'ttWater'; wat.className = 'ttWater'; wrap.appendChild(wat); let dg = null;
    wat.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; dg = { y: e.clientY, top: wat.scrollTop, moved: false }; wat.setPointerCapture(e.pointerId); });
    wat.addEventListener('pointermove', (e) => { if (!dg) return; const d = e.clientY - dg.y; if (Math.abs(d) > 3) dg.moved = true; if (dg.moved) wat.scrollTop = dg.top - d; });
    wat.addEventListener('pointerup', (e) => { const g = dg; dg = null; if (!g || g.moved) return; const r = document.elementFromPoint(e.clientX, e.clientY); const row = r && r.closest && r.closest('[data-ttw]'); if (row) setPpem(+row.dataset.ttw); }); }
  { /* Handbuch F64: die gehintete Liste gibt es auch im Preview Panel (Window › Preview Panel) – dort statt rechts in der Edit-Ansicht */ const pw = document.getElementById('pvWin'); const pv = tool && pw && !pw.hidden ? pw.querySelector('.pvBody') : null;
    if (pv) { if (wat.parentNode !== pv) pv.appendChild(wat); wat.classList.add('inPv'); pw.classList.add('ttIn'); } else { if (wat.parentNode !== wrap) wrap.appendChild(wat); wat.classList.remove('inPv'); if (pw) pw.classList.remove('ttIn'); } }
  bar.hidden = false; wat.hidden = false; const sig = S.ppem + '|' + S.mode + '|' + tool + '|' + S.dir + '|' + (app.settings.ttwScale || 1);
  if (bar.dataset.sig !== sig) { bar.dataset.sig = sig; bar.innerHTML = '<input id="ttPx" type="number" min="6" max="200" value="' + S.ppem + '"><span>px</span><button data-ttp="1" title="Larger">▲</button><button data-ttp="-1" title="Smaller">▼</button>' +
    '<select id="ttMode">' + MODES.map(([k, l]) => '<option value="' + k + '"' + (S.mode === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' + (tool ? '<button data-ttd="1" class="ttDir" title="Hint direction (X): ' + (S.dir === 'x' ? 'horizontal' : 'vertical') + '">' + (S.dir === 'x' ? '⇄ x' : '⇅ y') + '</button>' : '<button data-ttx="1" title="Hide the TrueType view">×</button>'); }
  const name = activeGlyphName(); wat.innerHTML = waterfallHTML(name); if (name) paintWaterfall(name); lastName = name;
}
function setPpem(v) { st().ppem = Math.max(6, Math.min(200, Math.round(v) || 16)); saveSettings(); changed('view'); }

// ---- View › Show Pixel Preview: die übrigen Glyphen der Textzeile als Pixel (Größe und Modus wie die TrueType-Ansicht) ----
function drawPixelLine(ctx, S) {
  if (!app.settings.pixelPreview || S.preview) return; const T0 = st(); const upm = +app.font.project.unitsPerEm || 1000; const u = upm / T0.ppem; const v = S.v; const p = app.font.project;
  for (const it of S.items) {
    if (it.nl || it.missing || (S.act && it.i === S.act.i)) continue; const T = (q) => [v.ox + (q[0] + it.x) * v.s, v.oy - (q[1] + it.y) * v.s];
    const a = T([0, +p.ascender + 40]), b = T([it.w, +p.descender - 40]); if (b[0] < -50 || a[0] > S.W + 50) continue;
    const r = rasterFor(it.name, T0.ppem, T0.mode); if (!r) continue;
    ctx.save(); ctx.beginPath(); for (const P of app.font.flatPaths(it.name, app.master)) { if (!P.pts.length) continue; const n = P.pts.length, A0 = T(P.pts[0].a); ctx.moveTo(A0[0], A0[1]); for (let i = 1; i <= (P.closed === false ? n - 1 : n); i++) { const A = P.pts[i - 1], B = P.pts[i % n], c1 = T(A.r), c2 = T(B.l), e = T(B.a); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], e[0], e[1]); } ctx.closePath(); }
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.fill('nonzero'); ctx.stroke(); // ungerasterte Fläche wegnehmen
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const c = pixel(r, x, y, T0.mode); if (!c) continue;
      const ux = (r.px0 + x) * u, uy = (r.asc - y) * u; const A = T([ux, uy]), B = T([ux + u, uy - u]);
      ctx.fillStyle = isSub(T0.mode) ? 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')' : 'rgba(23,23,26,' + c[3].toFixed(3) + ')'; ctx.fillRect(Math.floor(A[0]), Math.floor(A[1]), Math.ceil(B[0] - A[0]) + 0.5, Math.ceil(B[1] - A[1]) + 0.5); }
    ctx.restore();
  }
}

export function registerTTView() {
  window.__ffTTV = { hintedPaths, rasterFor, pointIndexes, ttInstLoc };
  setTimeout(() => { const old = cmdById.get('showPixel'); const i = old ? commands.indexOf(old) : -1;
    const c = cmd('showPixel', 'View', 'Show Pixel Preview', '', () => { app.settings.pixelPreview = !app.settings.pixelPreview; saveSettings(); changed('view'); }, { checked: () => !!app.settings.pixelPreview, syn: 'pixel preview raster small size ppem bitmap' });
    if (i >= 0) { commands.splice(commands.length - 1, 1); commands[i] = c; } }, 0); // nach main.js (dort noch als „soon“ angelegt)
  evHooks.over.push(drawPixelLine);
  cmd('ttPointIdx', 'View', 'Show Point Indexes', '', () => { app.settings.ttPointIdx = !app.settings.ttPointIdx; saveSettings(); changed('view'); }, { checked: () => !!app.settings.ttPointIdx, syn: 'truetype point numbers indexes instructor punktnummern' });
  cmd('ttView', 'View', 'Show TrueType Pixels', '', () => { const S = st(); S.on = !S.on; saveSettings(); if (S.on && app.font.project.ttfAutohint && !ttfaAvailable()) toast('Pixels from the unhinted outline. ttfautohint runs in the Ductus Windows app.', 'info', 3500); changed('view'); },
    { checked: () => st().on, syn: 'truetype instructor pixel raster ppem cleartype grayscale hinting preview waterfall' });
  cmd('ttPpemUp', 'View', 'TrueType Pixels Larger', '', () => setPpem(st().ppem + 1), { enabled: () => st().on, hideDisabled: true });
  cmd('ttPpemDown', 'View', 'TrueType Pixels Smaller', '', () => setPpem(st().ppem - 1), { enabled: () => st().on, hideDisabled: true });
  onChange(() => renderBar());
}

// View › Show Point Indexes (wie im Glyphs-Instructor): TrueType-Punktnummern der exportierten Glyphe an den Knoten
let pidCache = { key: null, map: null };
export function pointIndexes(name, L) {
  const key = name + '|' + app.master + '|' + app.font.rev; if (pidCache.key === key) return pidCache.map; let map = null;
  try { const inst = (app.font.project.instances || []).find((x) => x.name === app.master); const d = exportFonts({ ttf: true, instances: inst ? [inst] : undefined }).files[0].data;
    const f = opentype.parse(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)); const { tables } = readTables(d); let gi = -1; for (let i = 0; i < f.numGlyphs; i++) if (f.glyphs.get(i).name === name) { gi = i; break; }
    if (gi >= 0) { const hv = new DataView(tables.head.buffer, tables.head.byteOffset); const lv = new DataView(tables.loca.buffer, tables.loca.byteOffset); const long = hv.getInt16(50) === 1; const off = (i) => (long ? lv.getUint32(4 * i) : 2 * lv.getUint16(2 * i));
      const N = tables.loca.length / (long ? 4 : 2) - 1; const entry = (i) => (i >= 0 && i < N ? tables.glyf.slice(off(i), off(i + 1)) : null); const gp = glyphPoints(entry, gi); const g = gp && (gp.simple || gp);
      if (g) { const sm = structMapAny(L, entry, gi) || new Map(); map = new Map(); const TP = ttPaths(L); let mx = Infinity; for (const P of TP) for (const q of P.pts) mx = Math.min(mx, q.a[0]); const dx = Math.min(...g.pts.filter((p) => p[2]).map((p) => p[0])) - (isFinite(mx) ? mx : 0);
        TP.forEach((P, ci) => P.pts.forEach((q, i) => { let b = -1, bd = 1.5; g.pts.forEach((p, k) => { if (!p[2]) return; const dd = Math.hypot(p[0] - q.a[0] - dx, p[1] - q.a[1]); if (dd < bd) { bd = dd; b = k; } }); const v = b >= 0 ? b : sm.get(ci + ':' + i); if (v != null) map.set(ci + ':' + i, v); })); } } } catch (e) { map = null; }
  pidCache = { key, map }; return map;
}
function drawPointIdx(ctx, name, L, T) {
  const m = pointIndexes(name, L); if (!m) return; ctx.save(); ctx.font = '10px system-ui, "Segoe UI", sans-serif'; ctx.fillStyle = '#5a6475'; ctx.textBaseline = 'bottom';
  ttPaths(L).forEach((P, ci) => P.pts.forEach((q, i) => { const v = m.get(ci + ':' + i); if (v == null) return; const A = T(q.a); ctx.fillText(String(v), A[0] + 5, A[1] - 4); })); ctx.restore();
}
