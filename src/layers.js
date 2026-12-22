// Ductus – Ebenen einer Glyphe: Master-Ebenen und ihre Zusatz-Ebenen
// Zwischen-Ebenen („Intermediate“, Brace {500}), Wechsel-Ebenen („Alternate“, Bracket [600‹]) und Sicherungen (Backup).
// Ebenen-Palette, Re-Interpolate, Show all Masters und die Interpolation für die Vorschau.
import { COLORS } from './fontview.js';
import { app, changed, onChange, curTab, activeGlyphName, activeKey, tabKey, recordLayers, recordLayer, snapshotLayer, layerStruct, toast, cmd, hooks, saveSettings } from './app.js';
import { clone, newLayer, partsHook, rawHook } from './model.js';
import { tracePath } from './geom.js';
import { colorAxisFont } from './coloraxis.js';
import * as GW from '../engine/fontbuilder.js';
import { sourceWeights, locsOf, virtualMasters } from '../engine/varmodel.js';
import { dialog } from './main.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtN = (v) => String(Math.round(v * 1000) / 1000);
const axesOf = () => { const ax = app.font.project.axes || []; return ax.length ? ax : [{ name: 'Weight', tag: 'wght' }]; };
export const masterLocs = (m) => { const l = locsOf(m) || [0]; const n = axesOf().length; const o = l.slice(0, n); while (o.length < n) o.push(0); return o; };
const masterObj = (name) => app.font.project.masters.find((m) => m.name === name);

// ---- Art und Name einer Ebene ----
export function isMasterKey(k) { return app.font.masters.includes(k); }
export function layerKind(g, k) { if (isMasterKey(k)) return 'master'; const L = g && g.layers[k]; return (L && L.meta && L.meta.kind) || 'backup'; }
// Handbuch: Achsenkürzel in der Ebenen-Anzeige wie [90‹wg]
const AX_SHORT = { wght: 'wg', wdth: 'wd', ital: 'it', opsz: 'oz', slnt: 'sl' };
export const axShort = (tag) => { const t = String(tag || '').trim(); return AX_SHORT[t] || t; };
export function layerLabel(g, k) {
  if (isMasterKey(k)) return k; const L = g.layers[k]; const m = (L && L.meta) || {};
  if (m.kind === 'brace') { const b = GW.braceLocs(k) || []; return '{' + b.map(fmtN).join(', ') + '}'; }
  if (m.kind === 'bracket') { const i = GW.bracketInfo(k); if (!i) return k; if (i.rules && axesOf().length >= 1) return '[' + i.rules.map((r) => { const c = axShort(r.tag); return (r.min !== -Infinity ? fmtN(r.min) + '‹' : '') + c + (r.max !== Infinity ? '‹' + fmtN(r.max) : ''); }).join(', ') + ']'; { const ax = axesOf(); const c = ax.length ? axShort(ax[0].tag) : ''; /* alte Form [300] gilt für die erste Achse */ if (c) return '[' + (i.min !== -Infinity ? fmtN(i.min) + '‹' : '') + c + (i.max !== Infinity ? '‹' + fmtN(i.max) : '') + ']'; } /* Kürzel wie [300‹wg] (Handbuch) */ return '[' + (i.min !== -Infinity ? fmtN(i.min) : '') + (i.max !== Infinity ? '‹' + fmtN(i.max) : '') + ']'; }
  if (m.kind === 'smart') { const i = GW.smartPoleInfo(k); return i ? Object.keys(i.poles).map((a) => a + ' ' + (i.poles[a] === 'top' ? 'max' : 'min')).join(', ') : k; }
  return m.name || 'Backup';
}
// Zusatz-Ebenen eines Masters (Reihenfolge: Zwischen-, Wechsel-, Smart-, Sicherungs-Ebenen)
export function subLayers(g, master) {
  const order = { brace: 0, bracket: 1, smart: 2, backup: 3 };
  return Object.keys(g.layers).filter((k) => !isMasterKey(k) && g.layers[k].meta && g.layers[k].meta.master === master)
    .sort((a, b) => { const oa = g.layers[a].meta.ord, ob = g.layers[b].meta.ord; if (oa != null || ob != null) { const d = (oa ?? 1e9) - (ob ?? 1e9); if (d) return d; } /* Reihenfolge aus der Datei bzw. von Hand umsortiert */
      return (order[g.layers[a].meta.kind] - order[g.layers[b].meta.kind]) || ((GW.braceLocs(a) || [0])[0] - (GW.braceLocs(b) || [0])[0]); });
}
// Ort einer Ebene im Designraum
export function layerLoc(g, k) {
  if (isMasterKey(k)) return masterLocs(masterObj(k));
  const L = g.layers[k]; const ml = masterLocs(masterObj(L.meta.master));
  if (L.meta.kind === 'brace') { const b = GW.braceLocs(k).slice(); while (b.length < ml.length) b.push(ml[b.length]); return b.slice(0, ml.length); }
  return ml;
}
const braceKey = (locs) => '{' + locs.map(fmtN).join(', ') + '}';
const bracketKey = (master, min, max) => master + ' [' + (min != null && min !== '' ? fmtN(+min) : '') + (max != null && max !== '' ? '‹' + fmtN(+max) : '') + ']';

// ---- Interpolation (Ductus-Ebenen: Pfade, Komponenten, Anker, Breite) ----
const numsOf = (L) => { const o = [L.width || 0]; for (const P of L.paths) for (const q of P.pts) o.push(q.a[0], q.a[1], q.l[0], q.l[1], q.r[0], q.r[1]); for (const c of L.components) o.push(+c.x || 0, +c.y || 0, c.sx != null ? +c.sx : 1, c.sy != null ? +c.sy : 1, +c.angle || 0); for (const a of L.anchors) o.push(a.x, a.y); return o; };
function fromNums(T, v) {
  const L = { width: 0, paths: clone(T.paths), components: clone(T.components), anchors: clone(T.anchors) }; let k = 0; const n = () => Math.round(v[k++] * 100) / 100;
  L.width = n(); for (const P of L.paths) for (const q of P.pts) { q.a = [n(), n()]; q.l = [n(), n()]; q.r = [n(), n()]; }
  for (const c of L.components) { c.x = n(); c.y = n(); const sx = n(), sy = n(), an = n(); if (sx !== 1 || sy !== 1) { c.sx = sx; c.sy = sy; } else { delete c.sx; delete c.sy; } if (an) c.angle = an; else delete c.angle; }
  for (const a of L.anchors) { a.x = n(); a.y = n(); } return L;
}
// Quellen für die Interpolation einer Glyphe: Master-Ebenen (an Bracket-Stellen ggf. ersetzt) + Zwischen-Ebenen
function sourcesOf(g, target, opts = {}) {
  const src = [];
  for (const m of app.font.project.masters) {
    let k = m.name; if (!g.layers[k]) continue;
    if (opts.brackets) for (const bk of subLayers(g, m.name)) { if (g.layers[bk].meta.kind !== 'bracket') continue; const bi = GW.bracketInfo(bk); if (bi && GW.bracketActive(bi, axesOf().length > 1 ? target : target[0])) { k = bk; break; } }
    src.push({ key: k, locs: masterLocs(m) });
  }
  for (const k of Object.keys(g.layers)) { const L = g.layers[k]; if (!L.meta || L.meta.kind !== 'brace' || k === opts.exclude) continue; const l = layerLoc(g, k); if (!src.some((s) => s.locs.join() === l.join())) src.push({ key: k, locs: l }); }
  return src;
}
// Ebene einer Glyphe an einem beliebigen Ort (null, wenn nicht interpolierbar → dann nächste Quelle mit flag)
// HOI (hoi.js): interpolierte Ebene auf Kurvenbahnen setzen
export const hoiHook = { fn: null };
export function interpolateGlyph(name, target, opts = {}) {
  const g = app.font.glyph(name); if (!g) return null;
  const src = sourcesOf(g, target, opts); if (!src.length) return null;
  // opts.parts: Bauteile (Ecken, Pinsel …) vorher anwenden – für Vorschau und Export-Ansicht
  const LY = (k) => { const L = g.layers[k]; return opts.parts && L.parts && L.parts.length && partsHook.apply ? { ...L, paths: partsHook.apply(app.font, name, k, L), parts: undefined } : L; };
  const exact = src.find((s) => s.locs.join() === target.join()); if (exact) return { layer: LY(exact.key), exact: true };
  const st = layerStruct(LY(src[0].key)); const ok = src.filter((s) => layerStruct(LY(s.key)) === st);
  const nearest = () => { let b = src[0], d0 = Infinity; for (const s of src) { const d = s.locs.reduce((a, v, i) => a + Math.abs(v - target[i]), 0); if (d < d0) { d0 = d; b = s; } } return { layer: LY(b.key), incompatible: true }; };
  if (ok.length < src.length) return nearest();
  const w = sourceWeights(ok.map((s) => s.locs), target, 0); const vs = ok.map((s) => numsOf(LY(s.key)));
  const out = vs[0].map((_, i) => vs.reduce((a, v, j) => a + (w[j] ? v[i] * w[j] : 0), 0));
  const lay = fromNums(LY(ok[0].key), out); if (hoiHook.fn && !opts.noHOI) try { hoiHook.fn(name, target, lay); } catch (e) { console.error(e); }
  return { layer: lay };
}

// ---- Bearbeiten der Ebenen (mit Rückgängig) ----
const tabState = () => { const t = curTab(); return t && t.type === 'edit' ? { tab: app.tab, keys: t.keys && t.keys.length === t.text.length ? t.keys.slice() : null } : null; };
function setTabKey(key) { const t = curTab(); if (!t || t.type !== 'edit') return; if (!t.keys || t.keys.length !== t.text.length) t.keys = t.text.map(() => null); t.keys[t.active] = key; }
function change(label, name, fn) {
  const g = app.font.glyph(name); const before = {}; for (const k in g.layers) before[k] = clone(g.layers[k]); const tb = tabState();
  const r = fn(g); const map = {};
  for (const k of new Set(Object.keys(before).concat(Object.keys(g.layers)))) { const b = before[k] || null, a = g.layers[k] ? clone(g.layers[k]) : null; if (JSON.stringify(a) !== JSON.stringify(b)) map[k] = { before: b, after: a }; }
  const ta = tabState(); recordLayers(label, name, map, tb && ta && JSON.stringify(tb.keys) !== JSON.stringify(ta.keys) ? { tab: app.tab, before: tb.keys, after: ta.keys } : null);
  return r;
}
export function selectLayer(key) {
  const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g || !g.layers[key]) return;
  const t = curTab(); const keysOn = t && t.keys && t.keys.length === t.text.length && t.keys.some(Boolean);
  if (isMasterKey(key) && !keysOn) app.master = key;
  else { setTabKey(key); app.master = app.font.masterOfKey(name, key); }
  if (!app.settings.keepSelSync) app.sel.clear(); changed('master');
}
function stamp() { const d = new Date(); return d.toLocaleString('en-US', { month: 'short' }) + ' ' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
// „+“: Kopie der aktiven Ebene als Sicherung (wie Glyphs); die neue Ebene wird gleich ausgewählt
export function addBackupLayer() {
  const name = activeGlyphName(); if (!name) return; const src = activeKey();
  const key = change('Add Layer', name, (g) => { const k = '~FF' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const L = clone(g.layers[src]); delete L.meta; L.meta = { kind: 'backup', master: app.font.masterOfKey(name, src), name: stamp() }; g.layers[k] = L; return k; });
  selectLayer(key); toast('Layer “' + app.font.glyph(name).layers[key].meta.name + '” added – a copy to try things out. It is not exported.', 'ok');
}
// Handbuch D122: Bauteil-Glyphen (_corner/_cap/_segment/_brush) bekommen Zwischen-Ebenen für Breite/Höhe statt Achsen-Orte
export const isPartGlyph = (n) => /^_(corner|cap|segment|brush)\./.test(n || '');
export async function addPartScaleLayer() {
  const name = activeGlyphName(); if (!name) return; const src = activeKey(); const master = app.font.masterOfKey(name, src);
  const r = await dialog('Add Intermediate Layer – ' + name, '<div class="hint">Draw the part as it should look at this size. Scaling the part in a glyph then interpolates between the master and these layers instead of stretching.</div><label class="fld">Width <input type="number" id="psW" value="150" step="5"> %</label> <label class="fld">Height <input type="number" id="psH" value="100" step="5"> %</label>', [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const w = +document.getElementById('psW').value || 100, h = +document.getElementById('psH').value || 100;
  if (w === 100 && h === 100) { toast('Width and height 100 % is the master itself.', 'info'); return; }
  const key = change('Add Intermediate Layer', name, (g) => { const k = '~FF' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const L = clone(g.layers[master]); delete L.meta; L.meta = { kind: 'backup', master, name: 'Width ' + w + '% Height ' + h + '%' }; g.layers[k] = L; return k; });
  selectLayer(key); toast('Intermediate layer “Width ' + w + '% Height ' + h + '%” added. Change its outline; scaled parts interpolate towards it.', 'ok', 5000);
}
async function locDialog(title, defLocs, hint) {
  const ax = axesOf();
  const VM = virtualMasters(app.font.project);
  const body = '<p class="dlgHint">' + hint + '</p>' + (VM.length ? '<div class="dlgRow vmPick"><span>Virtual Master</span>' + VM.map((v, k) => '<button class="pbtn" data-vm="' + k + '" title="Put the layer at this virtual master">' + esc(v.label) + '</button>').join('') + '</div>' : '') + ax.map((a, i) => '<label class="dlgRow"><span>' + esc(a.name || a.tag) + ' (' + esc(a.tag || '') + ')</span><input data-ax="' + i + '" value="' + fmtN(defLocs[i]) + '" placeholder="' + fmtN(masterLocs(masterObj(app.master))[i]) + '" title="Leave empty to use the value of the current master"></label>').join('');
  const pr = dialog(title, body, [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: 'ok' }]);
  const B = document.querySelector('#dlgBody'); B.onclick = (e) => { const t = e.target.closest('[data-vm]'); if (!t) return; const v = VM[+t.dataset.vm]; ax.forEach((_, i) => { const el = B.querySelector('[data-ax="' + i + '"]'); if (el && v.locs[i] != null) el.value = fmtN(v.locs[i]); }); };
  const r = await pr; B.onclick = null; if (r !== 'ok') return null;
  const ml = masterLocs(masterObj(app.master)); /* Handbuch E40: leeres Feld = Koordinate des aktuellen Masters */
  return ax.map((_, i) => { const v = String((document.querySelector('#dlgBody [data-ax="' + i + '"]') || {}).value ?? '').trim(); return v === '' ? +ml[i] || 0 : +v; });
}
// Zwischen-Ebene (Brace): Ort abfragen, gleich richtig interpoliert anlegen und auswählen (Glyphs: erst kopieren, dann Re-Interpolate)
export async function addIntermediateLayer(locs) {
  const name = activeGlyphName(); if (!name) return; const g = app.font.glyph(name);
  const ms = app.font.project.masters; const cur = masterLocs(masterObj(app.master)); const i0 = ms.findIndex((m) => m.name === app.master);
  const other = masterLocs(ms[i0 + 1] || ms[i0 - 1] || masterObj(app.master)); const mid = cur.map((v, i) => Math.round((v + other[i]) / 2));
  { const vm = virtualMasters(app.font.project).find((v) => !g.layers[braceKey(v.locs)]); if (vm && !locs) { mid.length = 0; mid.push(...vm.locs); } } /* Virtual Master: dort fehlt die Ebene noch */
  if (!locs) locs = await locDialog('Add Intermediate Layer', mid, 'Where in the design space should this glyph get an extra drawing? The new layer is interpolated there right away, so you can start correcting it.');
  if (!locs || locs.some((v) => isNaN(v))) return;
  { const ak = activeKey && activeKey(); const bi = ak && GW.bracketInfo(ak); if (bi && !bi.brace) { /* aktive Wechsel-Ebene: Zwischen-Ebene der Wechsel-Form (Handbuch E49) */
    const key2 = ak.replace(/\s*\[/, ' ' + braceKey(locs) + ' ['); if (g.layers[key2]) { selectLayer(key2); return; }
    change('Add Intermediate Layer', name, (gg) => { const L = clone(gg.layers[ak]); L.meta = { kind: 'bracket', master: bi.master }; gg.layers[key2] = L; });
    selectLayer(key2); toast('Intermediate layer ' + braceKey(locs) + ' of the alternate “' + layerLabel(g, ak) + '” added. It only counts where the alternate is active.', 'ok', 5000); return; } }
  const key = braceKey(locs); if (g.layers[key]) { selectLayer(key); toast('This glyph already has a layer at ' + key + '.', 'info'); return; }
  const ip = interpolateGlyph(name, locs);
  change('Add Intermediate Layer', name, (gg) => { const L = clone(ip && ip.layer ? ip.layer : gg.layers[app.master]); L.meta = { kind: 'brace', master: app.master }; gg.layers[key] = L; });
  selectLayer(key);
  toast(ip && ip.incompatible ? 'Intermediate layer ' + key + ' added as a copy: the masters are not compatible, so it could not be interpolated.' : 'Intermediate layer ' + key + ' added and interpolated. It acts like an extra master for this glyph.', ip && ip.incompatible ? 'warn' : 'ok', 5000);
}
// Wechsel-Ebene (Bracket): ab welchem Achsenwert die andere Form gilt
export async function addAlternateLayer(range) {
  const name = activeGlyphName(); if (!name) return; const g = app.font.glyph(name); const ax = axesOf()[0];
  if (!range && axesOf().length > 1) { // mehrere Achsen: Bereich je Achse (leer = ohne Grenze), Schlüssel „Master [wght 600‹; wdth ‹80]“
    const ml = masterLocs(masterObj(app.master)); const AX = axesOf();
    const body = '<p class="dlgHint">An alternate layer replaces the “' + esc(app.master) + '” drawing inside a region of the design space. Fill in only the axes that matter; empty = no limit. All empty = “[]”, active everywhere (use it with the parameter “Feature for Feature Variations”, e.g. ss01).</p>' +
      AX.map((a, i) => '<label class="dlgRow"><span>' + esc(a.name || a.tag) + ' from</span><input data-brmin="' + i + '" value="' + (i === 0 ? fmtN(ml[0]) : '') + '" style="width:70px"> up to <input data-brmax="' + i + '" value="" style="width:70px"></label>').join('');
    const r = await dialog('Add Alternate Layer', body, [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: 'ok' }]); if (r !== 'ok') return;
    const rules = AX.map((a, i) => [a, document.querySelector('[data-brmin="' + i + '"]').value.trim(), document.querySelector('[data-brmax="' + i + '"]').value.trim()]).filter((x) => x[1] !== '' || x[2] !== '');
    if (rules.some((x) => (x[1] !== '' && isNaN(+x[1])) || (x[2] !== '' && isNaN(+x[2])))) { toast('Enter numbers for the axis limits.', 'warn'); return; }
    const key = !rules.length ? app.master + ' []' : app.master + ' [' + rules.map(([a, lo, hi]) => (a.tag || 'wght').trim() + ' ' + (lo !== '' ? fmtN(+lo) : '') + (hi !== '' ? '‹' + fmtN(+hi) : '')).join('; ') + ']';
    if (g.layers[key]) { selectLayer(key); return; }
    change('Add Alternate Layer', name, (gg) => { const L = clone(gg.layers[app.master]); delete L.meta; L.meta = { kind: 'bracket', master: app.master }; gg.layers[key] = L; });
    selectLayer(key); toast('Alternate layer ' + layerLabel(g, key) + ' added.', 'ok', 4000); return;
  }
  if (!range) {
    const ml = masterLocs(masterObj(app.master))[0];
    const body = '<p class="dlgHint">An alternate layer replaces the “' + esc(app.master) + '” drawing inside an axis range – for example a “$” without the bar through it in heavy weights. Leave a field empty for “no limit”; both empty = “[]”, active everywhere (use it with the parameter “Feature for Feature Variations”, e.g. ss01).</p>' +
      '<label class="dlgRow"><span>' + esc(ax.name || ax.tag) + ' from</span><input id="brMin" value="' + fmtN(ml) + '"></label><label class="dlgRow"><span>up to (not including)</span><input id="brMax" value=""></label>';
    const r = await dialog('Add Alternate Layer', body, [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: 'ok' }]); if (r !== 'ok') return;
    range = [document.getElementById('brMin').value.trim(), document.getElementById('brMax').value.trim()];
  }
  if ((range[0] !== '' && isNaN(+range[0])) || (range[1] !== '' && isNaN(+range[1]))) { toast('Enter numbers for the axis range.', 'warn'); return; }
  /* beide leer = „[]“ ohne Grenzen: gilt überall, sinnvoll mit dem Parameter „Feature for Feature Variations“ (z. B. ss01) */
  const key = bracketKey(app.master, range[0], range[1]); if (g.layers[key]) { selectLayer(key); return; }
  change('Add Alternate Layer', name, (gg) => { const L = clone(gg.layers[app.master]); delete L.meta; L.meta = { kind: 'bracket', master: app.master }; gg.layers[key] = L; });
  selectLayer(key); toast('Alternate layer ' + layerLabel(g, key) + ' added. Draw the other shape here; it must stay compatible with the other alternate layers.', 'ok', 5000);
}
/* Glyphs-Handbuch: auch eine Master-Ebene kann Alternate sein (Kontextmenü › Alternate). Die Master-Ebene trägt dann die Wechselform
   und den Achsenbereich (L.masterAlt = axisRules wie in der .glyphs-Datei), eine „[]“-Ebene desselben Masters die normale Form.
   Für den Export ist es gleich (rawHook tauscht beim Export: Master = „[]“-Zeichnung, Wechsel-Ebene = Master-Zeichnung). */
export function masterAltKey(m, rules) {
  const AX = axesOf(); const rs = [].concat(rules || []); const v = (x) => (x === undefined || x === null || x === '' ? null : +x);
  if (AX.length > 1 && rs.slice(1).some((r) => r && (v(r.min) != null || v(r.max) != null))) return m + ' [' + rs.map((r, i) => [AX[i], r || {}]).filter(([a, r]) => a && (v(r.min) != null || v(r.max) != null)).map(([a, r]) => (a.tag || 'wght').trim() + ' ' + (v(r.min) != null ? fmtN(v(r.min)) : '') + (v(r.max) != null ? '‹' + fmtN(v(r.max)) : '')).join('; ') + ']';
  const r = rs[0] || {}; return bracketKey(m, v(r.min), v(r.max));
}
export function masterAltLabel(g, m) { const L = g && g.layers[m]; if (!L || !L.masterAlt) return ''; const k = masterAltKey(m, L.masterAlt); const fake = { layers: { [k]: { meta: { kind: 'bracket', master: m } } } }; return layerLabel(fake, k); }
const emptyAltOf = (g, m) => Object.keys(g.layers).find((k) => g.layers[k].meta && g.layers[k].meta.kind === 'bracket' && g.layers[k].meta.master === m && /\[\s*\]$/.test(k));
export async function masterAsAlternate(m) {
  const name = activeGlyphName(); if (!name) return; const g = app.font.glyph(name); const L = g.layers[m]; if (!L) return; selectLayer(m);
  const AX = axesOf(); const cur = [].concat(L.masterAlt || []); const ml = masterLocs(masterObj(m));
  const val = (i, k) => { const r = cur[i]; if (r && r[k] !== undefined && r[k] !== null) return fmtN(+r[k]); return !L.masterAlt && i === 0 && k === 'min' ? fmtN(ml[0]) : ''; };
  const body = '<p class="dlgHint">The master layer “' + esc(app.font.masterLabel(m)) + '” becomes an Alternate layer: its drawing is used inside this axis range. Add a layer to this master, make it Alternate and leave both fields empty (“[]”) for the normal drawing. Empty field = no limit.</p>' +
    (AX.length ? AX : [{ name: 'Weight', tag: 'wght' }]).map((a, i) => '<label class="dlgRow"><span>' + esc(a.name || a.tag) + ' from</span><input data-mamin="' + i + '" value="' + val(i, 'min') + '" style="width:70px"> up to <input data-mamax="' + i + '" value="' + val(i, 'max') + '" style="width:70px"></label>').join('');
  const btns = [{ label: 'Cancel', value: null }]; if (L.masterAlt) btns.push({ label: 'Not Alternate', value: 'off' }); btns.push({ label: 'OK', primary: true, value: 'ok' });
  const r = await dialog('Master Layer as Alternate', body, btns); if (!r) return;
  if (r === 'off') { change('Master Layer Not Alternate', name, (gg) => { delete gg.layers[m].masterAlt; }); toast('“' + app.font.masterLabel(m) + '” is a normal master layer again.', 'ok', 3000); return; }
  const rules = (AX.length ? AX : [0]).map((_, i) => { const lo = document.querySelector('[data-mamin="' + i + '"]').value.trim(), hi = document.querySelector('[data-mamax="' + i + '"]').value.trim(); const o = {}; if (lo !== '') o.min = +lo; if (hi !== '') o.max = +hi; return o; });
  if (rules.some((o) => Object.values(o).some((x) => isNaN(x)))) { toast('Enter numbers for the axis limits.', 'warn'); return; }
  if (!rules.some((o) => Object.keys(o).length)) { toast('Enter at least one limit; for “[]” add a sub layer instead.', 'warn'); return; }
  change('Master Layer as Alternate', name, (gg) => { gg.layers[m].masterAlt = rules; });
  toast('“' + app.font.masterLabel(m) + '” is now the Alternate layer ' + masterAltLabel(app.font.glyph(name), m) + '.' + (emptyAltOf(g, m) ? '' : ' Add a “[]” layer for the normal drawing.'), 'ok', 5000);
}
/* Export: Master-als-Alternate in die gewohnte Form bringen (Master = „[]“, Wechsel-Ebene = Master-Zeichnung) */
rawHook.fn = (font, g, raw, s) => {
  for (const m of font.masters) { const L = g.layers[m]; if (!L || !L.masterAlt) continue; const ak = masterAltKey(m, L.masterAlt); if (g.layers[ak]) continue; /* gibt es schon eine gleiche Ebene: nicht doppeln */
    raw.layers[ak] = { contours: font.flatPaths(g.name, m).map((P) => ({ pts: P.pts.map((p) => ({ a: p.a.slice(), l: p.l.slice(), r: p.r.slice() })), ...(P.closed ? {} : { open: true }) })), anchors: L.anchors.map((a) => ({ ...a })), width: L.width };
    if (s.masterMetrics && s.masterMetrics[m]) s.masterMetrics[ak] = s.masterMetrics[m];
    const ek = emptyAltOf(g, m); if (!ek || !raw.layers[ek]) continue;
    raw.layers[m] = raw.layers[ek]; delete raw.layers[ek]; if (s.masterMetrics) { s.masterMetrics[m] = s.masterMetrics[ek]; delete s.masterMetrics[ek]; }
    if (s.components) { delete s.components[m]; if (!Object.keys(s.components).length) { delete s.components; if (s.mode === 'components') delete s.mode; } } }
};
export function reinterpolateLayer(key) {
  const name = activeGlyphName(); if (!name) return; const g = app.font.glyph(name); key = key || activeKey();
  if (isMasterKey(key)) { toast('Re-Interpolate works on intermediate, alternate and backup layers, not on masters.', 'info', 4000); return; }
  const ip = interpolateGlyph(name, layerLoc(g, key), { exclude: key });
  if (!ip || ip.incompatible) { toast('Could not re-interpolate: the masters of “' + name + '” are not compatible.', 'warn', 5000); return; }
  change('Re-Interpolate', name, (gg) => { const meta = gg.layers[key].meta; const bg = gg.layers[key].background; const L = clone(ip.layer); delete L.background; L.meta = meta; if (bg) L.background = bg; gg.layers[key] = L; });
  toast('Re-interpolated ' + layerLabel(g, key) + ' from the masters (Ctrl+Z undoes it).', 'ok');
}
export function deleteLayers(keys) {
  const name = activeGlyphName(); if (!name) return; const g = app.font.glyph(name); const ks = keys.filter((k) => !isMasterKey(k) && g.layers[k]); if (!ks.length) return; const m = g.layers[ks[0]].meta.master;
  change('Delete Layers', name, (gg) => { for (const k of ks) delete gg.layers[k]; const t = curTab(); if (t && t.keys) t.keys = t.keys.map((k) => (ks.includes(k) ? null : k)); });
  lySel.keys = new Set(); app.master = m; changed('master'); toast(ks.length + ' layers deleted.', 'ok');
}
export function deleteLayer(key) {
  const name = activeGlyphName(); if (!name) return; key = key || activeKey(); if (isMasterKey(key)) { toast('Masters are removed in File › Font Info › Masters.', 'info'); return; }
  const g = app.font.glyph(name); const lbl = layerLabel(g, key); const m = g.layers[key].meta.master;
  change('Delete Layer', name, (gg) => { delete gg.layers[key]; const t = curTab(); if (t && t.keys) t.keys = t.keys.map((k) => (k === key ? null : k)); });
  app.master = m; changed('master'); toast('Layer ' + lbl + ' deleted.', 'ok');
}
// Umbenennen: bei Zwischen-/Wechsel-Ebenen ändert der Name den Ort (wie Glyphs), Sicherungen bekommen einen neuen Namen
/* Glyphs: Doppelklick auf eine Sicherungs-Ebene = Name direkt in der Zeile ändern (Enter übernimmt, Esc bricht ab) */
let edBusyHooked = false;
function inlineRename(row, key) {
  if (!edBusyHooked) { edBusyHooked = true; const prev = hooks.sidebarBusy; hooks.sidebarBusy = () => { const a = document.activeElement; return !!(a && a.classList && a.classList.contains('lyNameEd')) || (prev ? prev() : false); }; }
  const nEl = row.querySelector('.lyN'); if (!nEl || row.querySelector('.lyNameEd')) return; const g = app.font.glyph(activeGlyphName()); const L = g && g.layers[key]; if (!L) return;
  const inp = document.createElement('input'); inp.className = 'lyNameEd'; inp.value = L.meta.kind === 'brace' || L.meta.kind === 'bracket' ? layerLabel(g, key) : L.meta.name || ''; const v0 = inp.value; inp.spellcheck = false; nEl.replaceWith(inp); inp.focus(); inp.select(); let done = false;
  const fin = (ok) => { if (done) return; done = true; const v = inp.value; /* Bedien-Abgleich P-D14: Feld schließt sofort (Fokus zurück an die Fläche) */ if (document.activeElement === inp) inp.blur(); if (ok && v.trim() && v.trim() !== v0.trim()) renameLayer(key, v); else changed('layers'); };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); fin(true); } if (e.key === 'Escape') { e.preventDefault(); fin(false); } });
  inp.addEventListener('blur', () => fin(true)); inp.addEventListener('click', (e) => e.stopPropagation()); inp.addEventListener('mousedown', (e) => e.stopPropagation());
}
export async function renameLayer(key, preset) {
  const name = activeGlyphName(); if (!name) return; key = key || activeKey(); const g = app.font.glyph(name); const L = g.layers[key]; if (!L || isMasterKey(key)) return;
  const kind = L.meta.kind;
  if (kind === 'brace' && preset == null) { const locs = await locDialog('Intermediate Layer Position', layerLoc(g, key), 'Move this intermediate layer to another place in the design space.'); if (!locs) return; return rekey(name, key, braceKey(locs)); }
  if (kind === 'bracket' && preset == null) { const i = GW.bracketInfo(key); const body = '<label class="dlgRow"><span>from</span><input id="brMin" value="' + (i.min !== -Infinity ? fmtN(i.min) : '') + '"></label><label class="dlgRow"><span>up to (not including)</span><input id="brMax" value="' + (i.max !== Infinity ? fmtN(i.max) : '') + '"></label>';
    const r = await dialog('Alternate Layer Range', body, [{ label: 'Cancel', value: null }, { label: 'OK', primary: true, value: 'ok' }]); if (r !== 'ok') return; return rekey(name, key, bracketKey(L.meta.master, document.getElementById('brMin').value.trim(), document.getElementById('brMax').value.trim())); }
  let nn = preset;
  if (nn == null) { const r = await dialog('Rename Layer', '<label class="dlgRow"><span>Name</span><input id="lyName" value="' + esc(L.meta.name || '') + '"></label>', [{ label: 'Cancel', value: null }, { label: 'Rename', primary: true, value: 'ok' }]); if (r !== 'ok') return;
    nn = document.getElementById('lyName').value; }
  nn = String(nn).trim(); if (!nn) return;
  // Glyphs-Schreibweise im Namen wandelt die Art: „{500}“ → Zwischen-Ebene, „[600]“ → Wechsel-Ebene
  if (GW.braceLocs(nn)) return convertLayer(key, 'brace', GW.braceLocs(nn));
  const bm = /^(?:.*?\s)?\[\s*(-?[\d.]*)\s*(?:[‹<-]\s*(-?[\d.]*))?\s*\]$/.exec(nn); if (bm) return convertLayer(key, 'bracket', [bm[1] || '', bm[2] || '']);
  const rb = /^(?:.*?\s)?\]\s*(-?[\d.]+)\s*\]$/.exec(nn); if (rb) return convertLayer(key, 'bracket', ['', rb[1]]); /* Glyphs-2-Schreibweise „]140]“ = gilt unterhalb 140 */
  change('Rename Layer', name, (gg) => { gg.layers[key].meta.name = nn; });
}
function rekey(name, key, nk) {
  const g = app.font.glyph(name); if (nk === key) return; if (g.layers[nk]) { toast('There is already a layer ' + nk + '.', 'warn'); return; }
  change('Change Layer Position', name, (gg) => { gg.layers[nk] = gg.layers[key]; delete gg.layers[key]; delete gg.layers[nk].meta.name; const t = curTab(); if (t && t.keys) t.keys = t.keys.map((k) => (k === key ? nk : k)); });
  changed('master');
}
// Art wechseln (Kontextmenü: Intermediate / Alternate / Backup)
export async function convertLayer(key, kind, arg) {
  const name = activeGlyphName(); if (!name) return; key = key || activeKey(); const g = app.font.glyph(name); const L = g.layers[key]; if (!L || isMasterKey(key)) return;
  let nk;
  if (kind === 'brace') { const locs = arg || await locDialog('Make Intermediate Layer', layerLoc(g, key), 'Where should this layer sit in the design space?'); if (!locs) return; nk = braceKey(locs); }
  else if (kind === 'bracket') { const M = L.meta.master; const ml = masterLocs(masterObj(M)); if (arg) nk = bracketKey(M, arg[0], arg[1]); else { /* Handbuch: nach „Alternate“ öffnen sich Felder für min/max */
      const AX = axesOf(); const body = '<p class="dlgHint">Region of the design space where this alternate shape is used. Empty = no limit; all empty = “[]”, active everywhere.</p>' + AX.map((a, i) => '<label class="dlgRow"><span>' + esc(a.name || a.tag) + ' min</span><input data-brmin="' + i + '" value="' + (i === 0 ? fmtN(ml[0]) : '') + '" style="width:70px"> max <input data-brmax="' + i + '" value="" style="width:70px"></label>').join('');
      const r = await dialog('Alternate', body, [{ label: 'Cancel', value: null }, { label: 'OK', primary: true, value: 'ok' }]); if (r !== 'ok') return;
      const rules = AX.map((a, i) => [a, document.querySelector('[data-brmin="' + i + '"]').value.trim(), document.querySelector('[data-brmax="' + i + '"]').value.trim()]);
      if (rules.some((x) => (x[1] !== '' && isNaN(+x[1])) || (x[2] !== '' && isNaN(+x[2])))) { toast('Enter numbers for the axis limits.', 'warn'); return; }
      if (AX.length <= 1) nk = bracketKey(M, rules[0] ? rules[0][1] : '', rules[0] ? rules[0][2] : '');
      else { const used = rules.filter((x) => x[1] !== '' || x[2] !== ''); nk = !used.length ? M + ' []' : M + ' [' + used.map(([a, lo, hi]) => (a.tag || 'wght').trim() + ' ' + (lo !== '' ? fmtN(+lo) : '') + (hi !== '' ? '‹' + fmtN(+hi) : '')).join('; ') + ']'; } } }
  else nk = '~FF' + Date.now().toString(36);
  if (g.layers[nk]) { toast('There is already a layer ' + nk + '.', 'warn'); return; }
  change('Change Layer Type', name, (gg) => { const X = gg.layers[key]; delete gg.layers[key]; X.meta = { kind, master: X.meta.master, ...(kind === 'backup' ? { name: X.meta.name || stamp() } : {}) }; gg.layers[nk] = X; const t = curTab(); if (t && t.keys) t.keys = t.keys.map((k) => (k === key ? nk : k)); });
  changed('master'); if (kind === 'brace') toast('Now an intermediate layer at ' + nk + '. Use Re-Interpolate to start from the interpolated shape.', 'ok', 4500);
}
export function duplicateLayer(key) {
  const name = activeGlyphName(); if (!name) return; key = key || activeKey(); const g = app.font.glyph(name);
  const nk = change('Duplicate Layer', name, (gg) => { const k = '~FF' + Date.now().toString(36); const L = clone(gg.layers[key]); L.meta = { kind: 'backup', master: app.font.masterOfKey(name, key), name: layerLabel(g, key) + ' copy' }; gg.layers[k] = L; return k; });
  selectLayer(nk);
}
// Sicherung als Master-Umriss übernehmen (Glyphs: „Use as Master“)
export function useAsMaster(key) {
  const name = activeGlyphName(); if (!name) return; key = key || activeKey(); const g = app.font.glyph(name); const L = g.layers[key]; if (!L || isMasterKey(key)) return;
  const m = L.meta.master;
  change('Use as Master', name, (gg) => { const old = gg.layers[m]; const nw = clone(L); delete nw.meta; gg.layers[m] = nw; const bk = clone(old); bk.meta = { kind: 'backup', master: m, name: 'Master ' + stamp() }; gg.layers[key] = bk; });
  selectLayer(m); toast('The layer is now the “' + m + '” master. The old master drawing was kept as a backup layer.', 'ok', 5000);
}

// Passt die Ebene zu ihren Partnern? Zwischen-Ebenen zu den Mastern, Wechsel-Ebenen zu den Wechsel-Ebenen gleichen Bereichs der anderen Master
function isBad(g, k, st) {
  const X = g.layers[k]; const kind = X.meta.kind;
  if (kind === 'brace' || kind === 'smart') return st != null && layerStruct(X) !== st;
  if (kind === 'bracket') { const r = k.slice(k.lastIndexOf(' [')); const mates = Object.keys(g.layers).filter((o) => o !== k && o.endsWith(r) && g.layers[o].meta && g.layers[o].meta.kind === 'bracket'); return mates.some((o) => layerStruct(g.layers[o]) !== layerStruct(X)); }
  return false;
}
// ---- Ebenen-Palette ----
// ---- Handbuch Palette › Layers: Auge (sichtbar als feine blaue Linie), Mehrfachauswahl (Umschalt/Strg), Umsortieren per Ziehen ----
const lySel = { glyph: null, keys: new Set() };
const lySelHas = (g, k) => lySel.glyph === g.name && lySel.keys.size > 1 && lySel.keys.has(k);
export function selectedLayerKeys() { const name = activeGlyphName(); const ak = activeKey(); if (lySel.glyph === name && lySel.keys.size > 1 && lySel.keys.has(ak)) return [...lySel.keys]; return ak ? [ak] : []; }
const EYE = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M1.5 8s2.4-4.2 6.5-4.2S14.5 8 14.5 8 12.1 12.2 8 12.2 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>';
const eye = (L, k) => '<span class="lyEye' + (L && L.visible ? ' on' : '') + '" data-lyeye="' + esc(k) + '" title="' + (L && L.visible ? 'Hide this layer behind the others' : 'Show this layer as a faint blue line while another layer is active') + '">' + EYE + '</span>';
function orderedKeys(g) { const out = []; for (const m of app.font.masters) { out.push(m); out.push(...subLayers(g, m)); } return out; }
export function toggleLayerVisible(key) {
  const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g || !g.layers[key]) return; const on = !g.layers[key].visible;
  const keys = lySel.glyph === name && lySel.keys.has(key) && lySel.keys.size > 1 ? [...lySel.keys] : [key];
  change(on ? 'Show Layer' : 'Hide Layer', name, (gg) => { for (const k of keys) if (gg.layers[k]) { if (on) gg.layers[k].visible = true; else delete gg.layers[k].visible; } });
  changed('layer');
}
function clickLayer(key, e) {
  const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g) return;
  if (lySel.glyph !== name) { lySel.glyph = name; lySel.keys = new Set([activeKey()]); }
  if (e.ctrlKey || e.metaKey) { if (lySel.keys.has(key) && lySel.keys.size > 1) lySel.keys.delete(key); else lySel.keys.add(key); }
  else if (e.shiftKey) { const all = orderedKeys(g); const a = all.indexOf(activeKey()), b = all.indexOf(key); if (a >= 0 && b >= 0) { lySel.keys = new Set(all.slice(Math.min(a, b), Math.max(a, b) + 1)); } }
  else lySel.keys = new Set([key]);
  const ak = lySel.keys.has(key) ? key : [...lySel.keys].pop(); if (ak && ak !== activeKey()) selectLayer(ak); else changed('master');
}
export function moveLayer(key, beforeKey) {
  const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g || isMasterKey(key) || !g.layers[key]) return false; const m = g.layers[key].meta.master;
  if (beforeKey && !isMasterKey(beforeKey) && (!g.layers[beforeKey] || g.layers[beforeKey].meta.master !== m)) { toast('Layers can only be reordered within their master.', 'info'); return false; }
  const list = subLayers(g, m).filter((k) => k !== key); const at = beforeKey && !isMasterKey(beforeKey) ? list.indexOf(beforeKey) : list.length; list.splice(at < 0 ? list.length : at, 0, key);
  const used = list.map((k) => g.layers[k].meta.ord).filter((v) => v != null).sort((a, b) => a - b); let top = used.length ? used[used.length - 1] : -1; const ords = list.map((k, i) => (i < used.length ? used[i] : ++top));
  change('Reorder Layers', name, (gg) => { list.forEach((k, i) => { gg.layers[k].meta.ord = ords[i]; }); }); changed('layer'); return true;
}
let lyDrag = null;
function initLayerDrag(sb) {
  sb.addEventListener('dragstart', (e) => { const r = e.target.closest && e.target.closest('.layerRow.lySub[data-lkey]'); if (!r) return; lyDrag = r.dataset.lkey; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', lyDrag); } catch (x) { /* */ } });
  sb.addEventListener('dragover', (e) => { if (!lyDrag) return; const r = e.target.closest && e.target.closest('.layerRow[data-lkey]'); if (!r) return; e.preventDefault(); sb.querySelectorAll('.layerRow.dropBefore').forEach((x) => x.classList.remove('dropBefore')); r.classList.add('dropBefore'); });
  sb.addEventListener('dragend', () => { lyDrag = null; sb.querySelectorAll('.layerRow.dropBefore').forEach((x) => x.classList.remove('dropBefore')); });
  sb.addEventListener('drop', (e) => { if (!lyDrag) return; const r = e.target.closest && e.target.closest('.layerRow[data-lkey]'); const k = lyDrag; lyDrag = null; if (!r) return; e.preventDefault();
    const t = r.dataset.lkey; const g = app.font.glyph(activeGlyphName()); if (!g || t === k) return;
    if (isMasterKey(t)) { if (g.layers[k].meta.master === t && g.layers[k].meta.kind === 'backup') { useAsMaster(k); return; } const subs = subLayers(g, t); if (g.layers[k].meta.master === t) moveLayer(k, subs[0] || null); else toast('Layers can only be reordered within their master.', 'info'); return; }
    moveLayer(k, t); });
}
// sichtbare Ebenen: feine blaue Linie, wenn eine andere Ebene der Glyphe aktiv ist
export function drawVisibleLayers(ctx, L, T) {
  const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g || !Object.values(g.layers).includes(L)) return;
  const ks = Object.keys(g.layers).filter((k) => g.layers[k].visible && g.layers[k] !== L && !(colorAxisFont() && app.font.masters.includes(k))); /* Farb-Achse: Master-Ebenen als gefüllter Stapel (coloraxis.js) */
  const cl = []; for (const m of app.font.masters) for (const e of (g.layers[m] && g.layers[m].assoc) || []) if (e !== L && e.raw && +e.raw.visible && e.paths) cl.push(e); /* sichtbare Farbebenen */
  if (!ks.length && !cl.length) return;
  ctx.save(); { const vc = (app.settings.drawColors || {}).visLayer; ctx.strokeStyle = vc || 'rgba(47,111,223,0.45)'; if (vc) ctx.globalAlpha = 0.6; } /* Farbe in Settings › Appearance (Handbuch) */ ctx.lineWidth = 1; ctx.beginPath();
  for (const k of ks) for (const Pp of app.font.flatPaths(name, k)) tracePath(ctx, Pp, T);
  for (const e of cl) for (const Pp of e.paths) tracePath(ctx, Pp, T);
  ctx.stroke(); ctx.restore();
}
const FUNNEL = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 2h10L7 6.5V10L5 11V6.5z" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>';
export function layerFilterMenu(x, y) {
  const S = app.settings; const tog = (k) => { S[k] = !S[k]; saveSettings(); changed('layers'); };
  const items = [
    { label: 'Only Show Layers from Current Master', checked: !!S.lyOnlyCur, run: () => tog('lyOnlyCur') },
    { label: 'Hide Backup Layers', checked: !!S.lyHideBackup, run: () => tog('lyHideBackup') },
  ];
  window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'layers', items, x, y, noColor: true } }));
}
function initLayerGrip(sb) {
  sb.addEventListener('pointerdown', (e) => {
    const gp = e.target.closest('[data-lygrip]'); if (!gp) return; const list = sb.querySelector('.lyList'); if (!list) return;
    e.preventDefault(); e.stopPropagation(); const y0 = e.clientY; const h0 = list.getBoundingClientRect().height;
    const mv = (ev) => { const h = Math.max(40, Math.min(900, h0 + ev.clientY - y0)); app.settings.lyH = h; list.style.maxHeight = 'none'; list.style.height = h + 'px'; list.style.overflowY = 'auto'; };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); saveSettings(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }, true);
  sb.addEventListener('dblclick', (e) => { if (!e.target.closest('[data-lygrip]')) return; e.stopPropagation(); delete app.settings.lyH; saveSettings(); changed('layers'); }, true);
}
export function layersPaletteHTML(g) {
  if (!g) return '<div class="lyEmpty">Select a glyph.</div>';
  const ak = activeKey(); const S = app.settings || {}; const lh = +S.lyH > 0 ? ' style="height:' + Math.round(+S.lyH) + 'px;max-height:none;overflow-y:auto"' : ''; /* auch größer ziehbar */
  let h = '<div class="lyList" role="listbox"' + lh + '>';
  const akM = isMasterKey(ak) ? ak : (g.layers[ak] && g.layers[ak].meta && g.layers[ak].meta.master) || app.master;
  app.font.masters.forEach((m, i) => {
    if (S.lyOnlyCur && m !== akM) return;
    const L = g.layers[m]; const n = L ? L.paths.length + L.components.length : 0; const st = L && layerStruct(L);
    h += '<div class="layerRow lyMaster' + (m === ak ? ' on' : '') + (lySelHas(g, m) ? ' msel' : '') + '" data-lkey="' + esc(m) + '" draggable="false"' + lcStyle(L) + '><span class="dot"></span>' + eye(L, m) + '<span class="lyN">' + esc(app.font.masterLabel(m)) + (L && L.masterAlt ? ' <b class="lyAltM" title="This master layer is an Alternate layer">' + esc(masterAltLabel(g, m)) + '</b>' : '') + '</span><span class="k">' + (n ? n + (n === 1 ? ' shape' : ' shapes') : 'empty') + (i < 9 ? ' · Ctrl+' + (i + 1) : '') + '</span></div>';
    for (const k of subLayers(g, m)) {
      const X = g.layers[k]; const kind = X.meta.kind; if (S.lyHideBackup && kind === 'backup' && k !== ak) continue; const bad = isBad(g, k, st);
      const tip = { brace: 'Intermediate layer: an extra master for this glyph at this place in the design space', bracket: 'Alternate layer: replaces the master drawing inside this axis range', smart: 'Smart component layer: the other end of a smart axis', backup: 'Backup layer: a copy to try things out (not exported)' }[kind];
      h += '<div class="layerRow lySub ' + kind + (k === ak ? ' on' : '') + (bad ? ' bad' : '') + (lySelHas(g, k) ? ' msel' : '') + '" data-lkey="' + esc(k) + '" draggable="true"' + lcStyle(X) + ' title="' + tip + (bad ? ' – not compatible with the master!' : '') + '"><span class="lyIcon">' + ({ brace: '{ }', bracket: '[ ]', smart: '◆', backup: '' }[kind]) + '</span>' + eye(X, k) + '<span class="lyN">' + esc(layerLabel(g, k)) + '</span><span class="k">' + (bad ? '<b class="lyBad">!</b>' : '') + '</span></div>';
    }
    if (hooks.layerRows) h += hooks.layerRows(g, m); /* Farbebenen (colorui.js) eingerückt unter dem Master, wie Glyphs */
  });
  h += '</div><div class="prow lyBtns"><button class="pbtn" data-lyact="add" title="Add a copy of the active layer (backup)">+</button><button class="pbtn" data-lyact="del" title="Delete the selected layer"' + (isMasterKey(ak) ? ' disabled' : '') + '>−</button><span class="lyGrip" data-lygrip title="Drag to change the height of the layer list"></span><button class="pbtn lyFilt' + (S.lyOnlyCur || S.lyHideBackup ? ' on' : '') + '" data-lyact="filter" title="Filter the layer list">' + FUNNEL + '</button><button class="pbtn" data-lyact="menu" title="More: intermediate and alternate layers, re-interpolate …">⋯</button></div>'; /* Glyphs 4: Griff mittig, Filter links vom Aktionsmenü ganz rechts */
  return h;
}
/* Ebenenfarbe (Set Layer Color): farbiger Streifen links in der Zeile */
function lcStyle(L) { if (!L || L.color == null) return ''; const c = Array.isArray(L.color) ? 'rgba(' + L.color.slice(0, 3).join(',') + ',' + ((L.color[3] ?? 255) / 255) + ')' : (COLORS[+L.color] || [])[2]; return c ? ' data-lcolor="1" style="box-shadow: inset 4px 0 0 ' + c + '"' : ''; }
function layerMenu(key, x, y) {
  const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g) return;
  const m = isMasterKey(key); const kind = layerKind(g, key);
  const items = [
    { label: 'Add Layer (Copy)', run: () => { selectLayer(key); addBackupLayer(); } },
    { label: 'Add Intermediate Layer…', run: () => (isPartGlyph(name) ? addPartScaleLayer() : addIntermediateLayer()) },
    { label: 'Add Alternate Layer…', run: () => { if (!m) selectLayer(g.layers[key].meta.master); addAlternateLayer(); } },
    '-',
    { label: 'Re-Interpolate', disabled: m, run: () => { const ks = selectedLayerKeys().filter((k) => !isMasterKey(k)); if (ks.length > 1 && ks.includes(key)) ks.forEach((k) => reinterpolateLayer(k)); else reinterpolateLayer(key); } },
    { label: kind === 'brace' ? 'Change Position…' : kind === 'bracket' ? 'Change Axis Range…' : 'Rename…', disabled: m, run: () => renameLayer(key) },
    { label: 'Duplicate', run: () => duplicateLayer(key) },
    '-',
    { label: 'Intermediate', checked: kind === 'brace', disabled: m || kind === 'brace' || kind === 'smart', run: () => convertLayer(key, 'brace') },
    { label: 'Alternate', checked: kind === 'bracket' || (m && !!(g.layers[key] && g.layers[key].masterAlt)), disabled: (!m && kind === 'bracket') || kind === 'smart', run: () => (m ? masterAsAlternate(key) : convertLayer(key, 'bracket')) },
    { label: 'Backup', checked: kind === 'backup', disabled: m || kind === 'backup' || kind === 'smart', run: () => convertLayer(key, 'backup') },
    '-',
    { label: 'Use as Master', disabled: m || kind === 'smart', run: () => useAsMaster(key) },
    { label: 'Delete Layer', disabled: m, run: () => deleteLayer(key) },
  ];
  if (hooks.layerMenuExtra) items.push(...hooks.layerMenuExtra(key, m)); /* Color Palette / Color / iColor / svg (colorui.js) */
  window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'layers', items, x, y } }));
}
export function initLayers() {
  const sb = document.getElementById('sidebar'); if (!sb) return;
  sb.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lyact]');
    const ey = e.target.closest('[data-lyeye]'); if (ey) { e.stopPropagation(); toggleLayerVisible(ey.dataset.lyeye); return; }
    if (b) { e.stopPropagation(); const a = b.dataset.lyact; if (a === 'add') addBackupLayer(); else if (a === 'del') { const ks = selectedLayerKeys().filter((k) => !isMasterKey(k)); if (ks.length > 1) deleteLayers(ks); else deleteLayer(); } else if (a === 'filter') { const r = b.getBoundingClientRect(); layerFilterMenu(r.left, r.bottom + 2); } else { const r = b.getBoundingClientRect(); layerMenu(activeKey(), r.left, r.bottom + 2); } return; }
    const r = e.target.closest('[data-lkey]'); if (r) { e.stopPropagation(); clickLayer(r.dataset.lkey, e); }
  }, true);
  initLayerDrag(sb); initLayerGrip(sb);
  /* Doppelklick robust erkennen: der erste Klick zeichnet die Liste neu, der Browser meldet dann oft kein dblclick */
  { let last = { k: null, t: 0 }; sb.addEventListener('pointerup', (e) => { const r = e.target.closest('[data-lkey]'); if (!r || e.button !== 0 || e.target.closest('.lyEye, .lyNameEd')) return; const now = performance.now(); const k = r.dataset.lkey;
      if (last.k === k && now - last.t < 450) { last = { k: null, t: 0 }; setTimeout(() => { const row = sb.querySelector('[data-lkey="' + CSS.escape(k) + '"]'); if (row) row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }, 0); } else last = { k, t: now }; }, true); }
  let dblGuard = 0;
  sb.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-lkey]'); if (r && !isMasterKey(r.dataset.lkey)) { if (performance.now() - dblGuard < 300) return; dblGuard = performance.now(); e.stopPropagation(); const k = r.dataset.lkey; const g = app.font.glyph(activeGlyphName()); const kind = g && g.layers[k] && g.layers[k].meta.kind;
    if (kind) { inlineRename(r, k); return; } renameLayer(k); } }, true);
  sb.addEventListener('contextmenu', (e) => { const r = e.target.closest('[data-lkey]'); if (!r) return; e.preventDefault(); e.stopPropagation(); if (r.dataset.lkey !== activeKey()) selectLayer(r.dataset.lkey); layerMenu(r.dataset.lkey, e.clientX, e.clientY); }, true);
  // Stelle der Textzeile zeigt eine andere Ebene: Master-Anzeige folgt (Metriken, Zonen, Kerning gehören zum Master)
  onChange((what) => {
    const t = curTab(); if (!t || t.type !== 'edit') return; const k = tabKey(t, t.active); if (!k) return;
    const m = app.font.masterOfKey(t.text[t.active], k); if (m !== app.master) { app.master = m; changed('master'); }
  });
}

// ---- Edit › Show all Masters: jede Glyphe der Zeile in allen Mastern nebeneinander ----
export function showAllMasters() {
  const t = curTab(); if (!t || t.type !== 'edit') return;
  const keysOn = t.keys && t.keys.length === t.text.length && t.keys.some(Boolean);
  if (keysOn && t.allMasters) { // zweites Mal: wieder normale Zeile (Ductus-Ergänzung)
    const text = [], keys = []; let lastK = null; t.text.forEach((n, i) => { if (t.keys[i] === '') return; if (text.length && text[text.length - 1] === n && t.keys[i] && lastK && n !== '\n') return; lastK = t.keys[i]; text.push(n); keys.push(null); });
    const act = t.text[t.active]; t.text = text; t.keys = null; t.allMasters = false; t.active = Math.max(0, text.indexOf(act)); t.cursor = Math.min(text.length, t.active + 1); changed('text'); return;
  }
  const ms = app.font.masters; const text = [], keys = [];
  const src = t.text.length ? t.text : [];
  // nur die Glyphen der aktuellen Zeile bzw. alle, wenn sie kurz ist
  let a = t.active; const actName = src[a];
  // wie Glyphs: nach den Mastern auch die Zwischen- und Wechsel-Ebenen der Glyphe
  const extraKeys = (n) => { const g = app.font.glyph(n); if (!g) return []; const ks = Object.keys(g.layers).filter((k) => !isMasterKey(k) && g.layers[k].meta && (g.layers[k].meta.kind === 'brace' || g.layers[k].meta.kind === 'bracket'));
    const br = ks.filter((k) => g.layers[k].meta.kind === 'brace').sort((x, y) => (layerLoc(g, x)[0] || 0) - (layerLoc(g, y)[0] || 0)); return br.concat(ks.filter((k) => g.layers[k].meta.kind === 'bracket').sort()); };
  const gap = app.font.glyph('space') ? 'space' : null; /* Handbuch E51: Wechsel-Ebenen mit Abstand nach den Mastern */
  src.forEach((n, i) => { if (n === '\n') { text.push(n); keys.push(null); return; } let gapDone = false; for (const m of ms.concat(extraKeys(n))) { const g0 = app.font.glyph(n); if (gap && !gapDone && g0 && g0.layers[m] && g0.layers[m].meta && g0.layers[m].meta.kind === 'bracket') { text.push(gap); keys.push(''); gapDone = true; } if (i === a && m === app.master) a = text.length; text.push(n); keys.push(m); } });
  t.text = text; t.keys = keys; t.allMasters = true; t.active = a; t.cursor = Math.min(text.length, a + 1);
  changed('text'); toast('Showing “' + (actName || '') + '” and the rest of the line in all ' + ms.length + ' masters. Choose the command again to go back.', 'info', 3500);
}

export function registerLayerCommands() {
  const E = () => !!activeGlyphName();
  cmd('addIntermediate', '', 'Add Intermediate Layer…', '', () => (isPartGlyph(activeGlyphName()) ? addPartScaleLayer() : addIntermediateLayer()), { enabled: E, syn: 'brace layer intermediate master virtual' });
  cmd('addAlternate', '', 'Add Alternate Layer…', '', () => addAlternateLayer(), { enabled: E, syn: 'bracket layer alternate switching shapes' });
  cmd('reinterpolate', '', 'Re-Interpolate Layer', '', () => reinterpolateLayer(), { enabled: () => E() && !isMasterKey(activeKey()), syn: 'brace bracket layer interpolate' });
  cmd('addLayerCopy', '', 'Add Layer (Backup Copy)', '', () => addBackupLayer(), { enabled: E, syn: 'layer backup copy' });
}
