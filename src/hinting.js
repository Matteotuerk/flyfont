// Ductus – Hinting: Ghost Hints (ein Punkt an Ober- oder Unterkante), View › Show Hints, Fenster „Hinting Preview“
// (Wasserfall und vergrößerte Pixel der exportierten Schrift, mit und ohne Hints, so wie der Browser bzw. Windows sie rastert).
import { ttfaAvailable, ttfaRun } from './ttfautohint.js';
import { app, curTab, activeGlyphName, activeLayer, editLayer, cmd, toast, saveSettings, changed, hooks } from './app.js';
import { exportFonts } from './io.js';
import { initHintEdit } from './hintedit.js';
import { dialog, selNodes } from './main.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isEdit = () => curTab().type === 'edit';

// ---- Anzeige der Ghost Hints: Linie an der Kante mit Pfeil nach außen ----
export function drawGhostHints(ctx, L, T, width) {
  for (const h of (L.hints || []).filter((x) => x.ghost && !x.raw)) {
    const a = L.paths[h.o[0]] && L.paths[h.o[0]].pts[h.o[1]]; if (!a) continue;
    const A = T([0, a.a[1]]), B = T([width, a.a[1]]); const up = h.ghost === 'top' ? -1 : 1;
    ctx.save(); ctx.strokeStyle = 'rgba(214,137,16,0.85)'; ctx.fillStyle = 'rgba(214,137,16,0.13)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.fillRect(A[0], Math.min(A[1], A[1] + up * 10), B[0] - A[0], 10);
    ctx.beginPath(); ctx.moveTo(A[0] - 8, A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(A[0] - 12, A[1]); ctx.lineTo(A[0] - 6, A[1] + up * 7); ctx.lineTo(A[0] - 18, A[1] + up * 7); ctx.closePath(); ctx.fillStyle = 'rgba(214,137,16,0.85)'; ctx.fill();
    ctx.restore();
  }
}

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

export function registerHinting() {
  initHintEdit();
  cmd('showHints', 'View', 'Show Hints', '', () => { app.settings.showHints = app.settings.showHints === false; saveSettings(); changed('view'); }, { checked: () => app.settings.showHints !== false });
  cmd('addGhostHint', 'Path', 'Add Ghost Hint', '', addGhostHint, { enabled: () => isEdit() && selNodes().length === 1, syn: 'hint hinting ghost edge top bottom' });
  cmd('flipGhostHint', 'Path', 'Flip Ghost Hints (top ↔ bottom)', '', flipGhost, { enabled: () => isEdit() && !!activeLayer() && (activeLayer().hints || []).some((h) => h.ghost) });
  cmd('hintingPreview', 'Window', 'Hinting Preview', '', hintingPreview, { syn: 'hinting pixel small sizes rasterize waterfall cleartype' });
  hooks.ctx.push((d, ids) => (isEdit() && selNodes().length === 1 && !ids.includes('addGhostHint') ? ids.concat(['-', 'addGhostHint']) : ids));
}
