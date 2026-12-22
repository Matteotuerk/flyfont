// Ductus – Smart Components: Eigenschaften (Achsen) einer Teil-Glyphe festlegen, Pol-Ebenen anlegen, Regler für eingesetzte Teile
import { app, changed, activeGlyphName, activeLayer, activeKey, snapshotLayer, recordLayer, editFont, toast, cmd, hooks, onChange } from './app.js';
import { clone } from './model.js';
import * as GW from '../engine/fontbuilder.js';
import { dialog } from './main.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const smartAxesOf = (g) => (g && g.extra && g.extra.smartAxes) || [];
const fmtN = (v) => String(Math.round(v * 100) / 100);

// ---- Smart Glyph Settings (an der Teil-Glyphe) ----
// Eigenschaften mit Minimum/Maximum; zu jeder Eigenschaft gehört je Master eine Pol-Ebene. Fehlende Pol-Ebenen legt Ductus gleich an.
/* Handbuch „Smart Glyphs“: alle CJK-Radikale und koreanischen Grundformen sind Smart-Glyphen, dazu alle Namen mit „_smart.“ oder „_part.“ */
export function isSmartGlyph(g) {
  if (!g) return false; if (/^_(smart|part)\./.test(g.name) || smartAxesOf(g).length) return true;
  const u = g.unicode; if (u != null && ((u >= 0x2e80 && u <= 0x2fdf) || (u >= 0x1100 && u <= 0x11ff) || (u >= 0x3130 && u <= 0x318f) || (u >= 0xa960 && u <= 0xa97f) || (u >= 0xd7b0 && u <= 0xd7ff))) return true;
  return /-radical(\.|$)/.test(g.name);
}
export async function smartGlyphSettings() {
  const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g) return;
  let axes = clone(smartAxesOf(g)); if (!axes.length) axes = [{ name: 'Width', bottom: 0, top: 100, masterPole: 'bottom' }];
  const row = (a, i) => '<div class="smartRow sgRow" data-i="' + i + '"><input class="num" data-f="name" value="' + esc(a.name) + '" style="width:100px" title="Property name, for example Width or Height"><span>from <input class="num" data-f="bottom" value="' + fmtN(+a.bottom || 0) + '"> to <input class="num" data-f="top" value="' + fmtN(+a.top || 0) + '"></span><select data-f="masterPole" title="Which end the master drawing stands for"><option value="bottom"' + (a.masterPole !== 'top' ? ' selected' : '') + '>master = min</option><option value="top"' + (a.masterPole === 'top' ? ' selected' : '') + '>master = max</option></select></div>';
  // Reiter „Layers“ wie Glyphs (Handbuch D103): jede Zusatz-Ebene einem Ende (Min/Max) je Eigenschaft zuordnen; ohne Zuordnung = normale Ebene
  const LS = Object.keys(g.layers).filter((k) => !app.font.masters.includes(k)).map((k) => { const i = GW.smartPoleInfo(k); const L = g.layers[k]; const meta = L.meta || {};
    if (i) return { key: k, master: i.master, poles: { ...i.poles }, label: k }; if (meta.kind === 'backup' || meta.kind === 'smart') return { key: k, master: meta.master || app.master, poles: {}, label: meta.name || k }; return null; }).filter(Boolean);
  let addN = 0;
  const layersSect = () => { const ax = axes.filter((a) => a.name);
    return '<div class="sgLayers"><div class="sgLHead"><b>Layers</b><span class="dlgHint">Which end of each property a layer shows. “–” = not used for this property.</span></div>' +
      LS.map((x, li) => '<div class="smartRow sgLRow"><span class="sgLName" title="' + esc(x.master) + '">' + esc(x.master) + ' · ' + esc(x.label.replace(/^.*?#\s*/, '#')) + '</span>' + ax.map((a) => '<label>' + esc(a.name) + ' <select data-sgl="' + li + '" data-sga="' + esc(a.name) + '"><option value="">–</option><option value="bottom"' + (x.poles[a.name] === 'bottom' ? ' selected' : '') + '>Min</option><option value="top"' + (x.poles[a.name] === 'top' ? ' selected' : '') + '>Max</option></select></label>').join('') + '</div>').join('') +
      '<div class="prow"><button class="pbtn" id="sgAddLayer" type="button" title="New layer for the current master, e.g. for both properties at their other end">+ Layer</button></div></div>'; };
  const onLChange = (e) => { const t = e.target; if (t.dataset.sgl == null) return; const x = LS[+t.dataset.sgl]; if (t.value) x.poles[t.dataset.sga] = t.value; else delete x.poles[t.dataset.sga]; };
  document.addEventListener('change', onLChange, true);
  const onLClick = (e) => { if (e.target.id !== 'sgAddLayer') return; axes = read(); const poles = {}; for (const a of axes) if (a.name) poles[a.name] = a.masterPole === 'top' ? 'bottom' : 'top'; LS.push({ key: null, master: app.master, poles, label: 'new layer ' + ++addN }); document.getElementById('dlgBody').innerHTML = body(); };
  document.addEventListener('click', onLClick, true);
  const body = () => '<p class="dlgHint">A smart component changes its shape with sliders. Each property needs a second drawing per master: the layer for the other end. Ductus creates those layers for you – they appear in the Layers palette, where you redraw them (same points, other shape).</p><div id="sgRows">' + axes.map(row).join('') + '</div><div class="prow"><button class="pbtn" id="sgAdd" type="button">+ Property</button><button class="pbtn" id="sgDel" type="button">− Last</button></div>' + layersSect();
  const read = () => [...document.querySelectorAll('#sgRows .sgRow')].map((r) => ({ name: r.querySelector('[data-f=name]').value.trim(), bottom: +r.querySelector('[data-f=bottom]').value || 0, top: +r.querySelector('[data-f=top]').value || 0, masterPole: r.querySelector('[data-f=masterPole]').value }));
  const onClick = (e) => { if (e.target.id === 'sgAdd') { axes = read(); axes.push({ name: 'Height', bottom: 0, top: 100, masterPole: 'bottom' }); document.getElementById('dlgBody').innerHTML = body(); } if (e.target.id === 'sgDel') { axes = read(); axes.pop(); document.getElementById('dlgBody').innerHTML = body(); } };
  document.addEventListener('click', onClick, true);
  const r = await dialog('Smart Glyph Settings – ' + name, body(), [{ label: 'Cancel', value: null }, { label: 'OK', primary: true, value: 'ok' }]);
  axes = r === 'ok' ? read() : null; document.removeEventListener('click', onClick, true); document.removeEventListener('change', onLChange, true); document.removeEventListener('click', onLClick, true);
  if (!axes) return;
  axes = axes.filter((a) => a.name && !/[#=,]/.test(a.name));
  let made = 0;
  editFont('Smart Glyph Settings', (F) => { const G = F.glyph(name);
    G.extra = G.extra || {}; if (axes.length) G.extra.smartAxes = axes; else delete G.extra.smartAxes;
    { /* Ebenen-Zuordnung: Schlüssel neu setzen (Pol-Ebene ↔ normale Ebene), neue Ebenen als Kopie des Masters */
      const taken = new Set(); const moves = [];
      for (const x of LS) { const poles = {}; for (const a of axes) if (x.poles[a.name]) poles[a.name] = x.poles[a.name]; const nk = Object.keys(poles).length ? GW.smartLayerName(x.master, poles) : null; moves.push([x, nk]); }
      const out = {}; for (const [x, nk] of moves) { const L = x.key ? G.layers[x.key] : (() => { const L = clone(G.layers[x.master]); delete L.meta; return L; })(); if (!L) continue; if (x.key) delete G.layers[x.key];
        if (nk && !taken.has(nk)) { taken.add(nk); L.meta = { kind: 'smart', master: x.master }; out[nk] = L; }
        else if (x.key) { const bk = x.key && !GW.smartPoleInfo(x.key) ? x.key : '~sg' + Math.random().toString(36).slice(2, 8); L.meta = { kind: 'backup', master: x.master, name: x.label.replace(/^.*?#\s*/, '') || 'Layer' }; out[bk] = L; } }
      Object.assign(G.layers, out); }
    // Pol-Ebenen: je Master und Eigenschaft die andere Seite (Kopie der Master-Ebene); entfernte Eigenschaften: Ebenen löschen
    for (const m of F.masters) for (const a of axes) { const pole = a.masterPole === 'top' ? 'bottom' : 'top'; const key = GW.smartLayerName(m, { [a.name]: pole });
      if (!G.layers[key]) { const L = clone(G.layers[m]); delete L.meta; L.meta = { kind: 'smart', master: m }; G.layers[key] = L; made++; } }
    for (const k of Object.keys(G.layers)) { const i = GW.smartPoleInfo(k); if (i && Object.keys(i.poles).some((p) => !axes.some((a) => a.name === p))) delete G.layers[k]; }
  });
  changed('font');
  toast(axes.length ? 'Smart glyph with ' + axes.length + ' propert' + (axes.length > 1 ? 'ies' : 'y') + (made ? '. ' + made + ' layer(s) for the other ends added – edit them in the Layers palette.' : '.') : 'No smart properties any more.', 'ok', 6000);
}

// ---- Regler für das gewählte Teil in einer Glyphe ----
function selSmart() {
  const L = activeLayer(); if (!L) return null;
  for (const k of app.sel) { if (k[0] !== 'k') continue; const i = +k.split(':')[1]; const c = L.components[i]; const g = c && app.font.glyph(c.ref); if (smartAxesOf(g).length) return { i, c, g, axes: smartAxesOf(g) }; }
  return null;
}
export function smartPaletteHTML() {
  const s = selSmart(); if (!s) return '';
  return '<div class="smartHead">' + esc(s.c.ref) + '</div>' + s.axes.map((a) => { const lo = Math.min(+a.bottom, +a.top), hi = Math.max(+a.bottom, +a.top); const v = s.c.piece && s.c.piece[a.name] != null ? +s.c.piece[a.name] : (a.masterPole === 'top' ? +a.top : +a.bottom);
    if (lo === 0 && hi === 1) return '<div class="smartRow"><span title="' + esc(a.name) + '">' + esc(a.name) + '</span><label class="chk" title="On/off property (0 or 1)"><input type="checkbox" data-smartc="' + esc(a.name) + '"' + (v >= 0.5 ? ' checked' : '') + '> on</label></div>';
    return '<div class="smartRow"><span title="' + esc(a.name) + '">' + esc(a.name) + '</span><input type="range" data-smart="' + esc(a.name) + '" min="' + lo + '" max="' + hi + '" step="' + ((hi - lo) <= 10 ? 0.1 : 1) + '" value="' + v + '"><input class="num" data-smartn="' + esc(a.name) + '" value="' + fmtN(v) + '"></div>'; }).join('') +
    '<div class="prow"><button class="pbtn" data-smartreset title="Back to the master drawing">Reset</button><button class="pbtn" data-cmd="smartGlyphSettings2" title="Open the part glyph to change its properties">Edit Part…</button></div>';
}
let live = null; // Schnappschuss beim Ziehen der Regler (ein Rückgängig-Schritt pro Zug)
function setPiece(axis, v, final) {
  const s = selSmart(); if (!s) return; const name = activeGlyphName();
  if (!live) live = snapshotLayer(name, app.master);
  s.c.piece = { ...(s.c.piece || {}), [axis]: Math.round(v * 100) / 100 };
  app.font.touch(); changed('layer');
  if (final) { const b = live; live = null; recordLayer('Smart Component', name, app.master, b); }
}
function showSmartPalette() { app.settings.palOpen = { ...(app.settings.palOpen || {}), smart: true }; if (!app.settings.sidebar) app.settings.sidebar = true; changed('view'); const el = document.querySelector('[data-pal="smart"]'); if (el) { el.scrollIntoView({ block: 'nearest' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 900); } }
export function initSmart() {
  { const ib = document.getElementById('infoBox'); if (ib) ib.addEventListener('click', (e) => { if (e.target.closest('[data-ibsmart]')) { e.target.blur(); openSmartDialog(); } }); }
  hooks.sidebarBusy = () => !!live;
  const sb = document.getElementById('sidebar'); if (!sb) return;
  bindSmartInputs(sb);
  onChange(() => { if (pop && !pop.hidden) { if (!selSmart()) pop.hidden = true; else if (!live && !pop.contains(document.activeElement)) pop.querySelector('.spBody').innerHTML = smartPaletteHTML(); } });
  hooks.ctx.push((d, ids) => { if (d.where === 'font') return ids; const g = activeGlyphName() && app.font.glyph(activeGlyphName()); const out = ids.slice();
    if (selSmart()) out.push('-', 'smartSettings'); if (g && (g.name.startsWith('_') || isSmartGlyph(g))) out.push('-', 'smartGlyphSettings'); return out; });
}
/* Handbuch „Using Smart Components“: Dialog „Smart Component“ (Info for Selection, Smart-Abzeichen, Kontextmenü) mit den Reglern */
let pop = null;
function openSmartDialog() {
  if (!selSmart()) return; if (!pop) { pop = document.createElement('div'); pop.id = 'smartPop'; pop.className = 'kfWin smartPop'; pop.innerHTML = '<div class="kfHead"><b>Smart Component</b><span class="spacer"></span><button class="kfX" title="Close">×</button></div><div class="spBody smartPal"></div>'; document.body.appendChild(pop);
    pop.querySelector('.kfX').onclick = () => { pop.hidden = true; }; pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { pop.hidden = true; e.stopPropagation(); } }); bindSmartInputs(pop); }
  pop.querySelector('.spBody').innerHTML = smartPaletteHTML(); pop.hidden = false;
  const ib = document.getElementById('infoBox'); const r = ib && !ib.hidden && ib.getBoundingClientRect(); if (r && r.width) { pop.style.left = Math.max(8, Math.min(innerWidth - 300, r.left)) + 'px'; pop.style.top = Math.max(8, r.top - 12 - Math.min(320, 60 + 34 * selSmart().axes.length)) + 'px'; } else { pop.style.left = (innerWidth / 2 - 140) + 'px'; pop.style.top = '120px'; }
  const f = pop.querySelector('input'); if (f) f.focus();
}
function bindSmartInputs(sb) {
  sb.addEventListener('input', (e) => { const a = e.target.dataset && (e.target.dataset.smart || e.target.dataset.smartn); if (!a || e.target.dataset.smartn) return; const n = sb.querySelector('[data-smartn="' + CSS.escape(a) + '"]'); if (n) n.value = e.target.value; setPiece(a, +e.target.value, false); });
  sb.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.smartc) { setPiece(e.target.dataset.smartc, e.target.checked ? 1 : 0, true); return; } const a = e.target.dataset && (e.target.dataset.smart || e.target.dataset.smartn); if (!a) return; const v = parseFloat(e.target.value); if (isNaN(v)) return; setPiece(a, v, true); });
  sb.addEventListener('click', (e) => { if (!e.target.closest('[data-smartreset]')) return; const s = selSmart(); if (!s) return; const name = activeGlyphName(); const b = snapshotLayer(name, app.master); delete s.c.piece; recordLayer('Smart Component', name, app.master, b); });
}
export function registerSmartCommands() {
  cmd('smartGlyphSettings', '', 'Show Smart Glyph Settings…', '', smartGlyphSettings, { enabled: () => !!activeGlyphName(), syn: 'smart component properties axes part' });
  cmd('smartGlyphSettings2', '', 'Edit Smart Part', '', () => { const s = selSmart(); if (s) window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: [s.c.ref], newTab: true } })); }, { enabled: () => !!selSmart() });
  cmd('smartSettings', '', 'Show Smart Component Settings', '', openSmartDialog, { enabled: () => !!selSmart(), syn: 'smart component sliders properties' });
}
