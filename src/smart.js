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
  /* Handbuch „Smart Glyph Settings“: zwei Reiter „Properties“ (Name, Minimum, Maximum; + und − unten links) und „Layers“ (links alle Ebenen,
     rechts je Eigenschaft Häkchen für Minimum oder Maximum; keines = Ebene gehört nicht zu dieser Eigenschaft) */
  const LS = [];
  for (const m of app.font.masters) if (g.layers[m]) LS.push({ key: m, master: m, poles: null, label: app.font.masterLabel ? app.font.masterLabel(m) : m, isMaster: true });
  for (const k of Object.keys(g.layers)) { if (app.font.masters.includes(k)) continue; const i = GW.smartPoleInfo(k); const L = g.layers[k]; const meta = L.meta || {};
    if (i) LS.push({ key: k, master: i.master, poles: { ...i.poles }, label: k.replace(/^.*?#\s*/, '') || k }); else if (meta.kind === 'backup' || meta.kind === 'smart') LS.push({ key: k, master: meta.master || app.master, poles: {}, label: meta.name || k }); }
  let addN = 0, tab = 'props', selP = 0, selL = Math.max(0, LS.findIndex((x) => x.key === activeKey()));
  const polesOf = (x) => (x.isMaster ? Object.fromEntries(axes.filter((a) => a.name).map((a) => [a.name, a.masterPole === 'top' ? 'top' : 'bottom'])) : x.poles);
  const readProps = () => { const rows = [...document.querySelectorAll('#sgRows .sgRow')]; if (!rows.length) return; axes = rows.map((r, i) => ({ ...axes[i], name: r.querySelector('[data-f=name]').value.trim(), bottom: +r.querySelector('[data-f=bottom]').value || 0, top: +r.querySelector('[data-f=top]').value || 0 })); };
  const propsTab = () => '<div class="sgHead"><span>Name</span><span>Minimum</span><span>Maximum</span></div><div id="sgRows">' + axes.map((a, i) => '<div class="smartRow sgRow' + (i === selP ? ' on' : '') + '" data-sgp="' + i + '"><input data-f="name" value="' + esc(a.name) + '" title="Property name, for example Width or Height"><input class="num" data-f="bottom" value="' + fmtN(+a.bottom || 0) + '"><input class="num" data-f="top" value="' + fmtN(+a.top || 0) + '"></div>').join('') + '</div>' +
    '<div class="sgBar"><button class="pbtn" id="sgAdd" type="button" title="Add a property">+</button><button class="pbtn" id="sgDel" type="button" title="Remove the selected property"' + (axes.length ? '' : ' disabled') + '>−</button></div>';
  const layersTab = () => { const ax = axes.filter((a) => a.name); const x = LS[selL];
    return '<div class="sgLWrap"><div class="sgSide">' + LS.map((y, li) => '<button type="button" class="sgLItem' + (li === selL ? ' on' : '') + '" data-sgl="' + li + '" title="' + esc(y.master) + '">' + esc(y.label) + (y.isMaster ? ' <i>master</i>' : '') + '</button>').join('') + '<button class="pbtn" id="sgAddLayer" type="button" title="New layer for the current master">+ Layer</button></div>' +
      '<div class="sgMain">' + (!x ? '<p class="dlgHint">No layers.</p>' : ax.map((a) => { const pv = polesOf(x)[a.name]; return '<div class="sgPole"><b>' + esc(a.name) + '</b><label class="chk"><input type="checkbox" data-sgpole="bottom" data-sga="' + esc(a.name) + '"' + (pv === 'bottom' ? ' checked' : '') + '> Minimum (' + fmtN(+a.bottom) + ')</label><label class="chk"><input type="checkbox" data-sgpole="top" data-sga="' + esc(a.name) + '"' + (pv === 'top' ? ' checked' : '') + '> Maximum (' + fmtN(+a.top) + ')</label></div>'; }).join('') || '<p class="dlgHint">Add a property first.</p>') + '</div></div>'; };
  const body = () => '<div class="sgTabs"><button type="button" data-sgtab="props" class="' + (tab === 'props' ? 'on' : '') + '">Properties</button><button type="button" data-sgtab="layers" class="' + (tab === 'layers' ? 'on' : '') + '">Layers</button></div>' + (tab === 'props' ? propsTab() : layersTab());
  const redraw = () => { document.getElementById('dlgBody').innerHTML = body(); };
  const onClick = (e) => { const t = e.target; if (!t.closest || !t.closest('#dlgBody')) return;
    const tb = t.closest('[data-sgtab]'); if (tb) { if (tab === 'props') readProps(); tab = tb.dataset.sgtab; redraw(); return; }
    const pr = t.closest('[data-sgp]'); if (pr && tab === 'props') { selP = +pr.dataset.sgp; document.querySelectorAll('#sgRows .sgRow').forEach((r) => r.classList.toggle('on', +r.dataset.sgp === selP)); }
    if (t.id === 'sgAdd') { readProps(); const used = new Set(axes.map((a) => a.name)); const nm = !used.has('Width') ? 'Width' : !used.has('Height') ? 'Height' : 'Property ' + (axes.length + 1); axes.push({ name: nm, bottom: 0, top: 100, masterPole: 'bottom' }); selP = axes.length - 1; redraw(); }
    if (t.id === 'sgDel') { readProps(); if (axes[selP]) axes.splice(selP, 1); selP = Math.max(0, Math.min(selP, axes.length - 1)); redraw(); }
    const li = t.closest('[data-sgl]'); if (li) { selL = +li.dataset.sgl; redraw(); }
    if (t.id === 'sgAddLayer') { LS.push({ key: null, master: app.master, poles: {}, label: 'New Layer ' + ++addN }); selL = LS.length - 1; redraw(); } };
  const onChange2 = (e) => { const t = e.target; if (t.dataset.sgpole == null) return; const x = LS[selL]; if (!x) return; const a = axes.find((q) => q.name === t.dataset.sga); if (!a) return;
    if (x.isMaster) { if (t.checked) a.masterPole = t.dataset.sgpole; else t.checked = true; /* die Master-Ebene steht immer für ein Ende */ }
    else if (t.checked) x.poles[a.name] = t.dataset.sgpole; else delete x.poles[a.name];
    redraw(); };
  document.addEventListener('click', onClick, true); document.addEventListener('change', onChange2, true);
  const r = await dialog('Smart Glyph Settings – ' + name, body(), [{ label: 'Cancel', value: null }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r === 'ok' && tab === 'props') readProps();
  document.removeEventListener('click', onClick, true); document.removeEventListener('change', onChange2, true);
  if (r !== 'ok') return;
  for (let k = LS.length - 1; k >= 0; k--) if (LS[k].isMaster) LS.splice(k, 1); /* Master-Ebenen: Zuordnung steckt in masterPole */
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
        else { const bk = x.key && !GW.smartPoleInfo(x.key) ? x.key : '~sg' + Math.random().toString(36).slice(2, 8); L.meta = { kind: 'backup', master: x.master, name: x.label.replace(/^.*?#\s*/, '') || 'Layer' }; out[bk] = L; } }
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
