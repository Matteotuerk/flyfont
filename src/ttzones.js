// Ductus – TrueType-Zonen und -Stämme je Master (wie die Glyphs-Parameter TTFZones / TTFStems) und die Schrift-Parameter
// TTFOvershootSuppressionBelowPPM, TTZoneRoundingThreshold, TTMinimumDistance, TTFBlueFuzz, gasp Table.
// Zone: { name, position, size } (size > 0 oben, < 0 unten; „xHeight“ rundet leichter auf); Stamm: { horizontal, name, width }.
// Ohne eigene Liste gelten wie in Glyphs die Alignment Zones aus Metrics bzw. die Stämme des Masters.
// Unbekannte Schlüssel (align, Deltas, Filter) bleiben beim Speichern erhalten.
import { app, changed } from './app.js';
import { zonesOf, ZONE_KEYS } from './glyphsio.js';
import { predicateError, predicateMatches } from '../engine/predicate.js';
import { glyphProps } from './extrametrics.js';
let fiRender = () => {};

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = { ascender: 'ascender', capHeight: 'capHeight', xHeight: 'xHeight', baseline: 'baseline', descender: 'descender' };
const pmOf = (master) => { const P = app.font.project; const i = Math.max(0, app.font.masters.indexOf(master)); return (P.masters || [])[i] || {}; };
// Zonen der PostScript-Metriken (Get PS zones)
export function psZones(master) {
  const P = app.font.project, m = pmOf(master), z = zonesOf(P, master); const pos = (k) => (k === 'baseline' ? 0 : +(m[k] ?? P[k] ?? 0));
  return ZONE_KEYS.map(([k]) => ({ name: NAMES[k], position: pos(k), size: +z[k] || 0 })).filter((x) => x.size || x.name === 'baseline');
}
export function psStems(master) {
  const P = app.font.project, m = pmOf(master), SD = P.stemDefs || [];
  if (SD.length) { const v = m.stemValues || P.stemValues || []; const iH = SD.findIndex((x) => x.horizontal), iV = SD.findIndex((x) => !x.horizontal); return SD.map((d, k) => ({ horizontal: d.horizontal ? 1 : 0, name: d.name, width: +(k === iH && m.stemH != null ? m.stemH : k === iV && m.stemV != null ? m.stemV : v[k]) || 0 })); }
  const out = []; if ((m.stemV ?? P.stemV) != null) out.push({ horizontal: 0, name: 'Vertical', width: +(m.stemV ?? P.stemV) }); if ((m.stemH ?? P.stemH) != null) out.push({ horizontal: 1, name: 'Horizontal', width: +(m.stemH ?? P.stemH) }); return out;
}
export const ttZones = (master) => { const m = pmOf(master); return m.ttZones || psZones(master); };
export const ttStems = (master) => { const m = pmOf(master); return m.ttStems || null; };
// Schrift-Parameter (als Custom Parameter der Schrift gespeichert)
const ALIAS = { TTFMinimumDistance: 'TTMinimumDistance', TTFZoneRoundingThreshold: 'TTZoneRoundingThreshold' }; /* Handbuch-Namen zuerst, ältere Ductus-Namen weiter lesen */
export function ttParam(name, def) { if (ALIAS[name]) { const v = ttParam0(name, undefined); return v !== undefined ? v : ttParam0(ALIAS[name], def); } return ttParam0(name, def); }
function ttParam0(name, def) { const x = (app.font.project.customParams || []).find((c) => c && c.name === name && !c.disabled); if (!x) return def; const v = x.value; return typeof v === 'object' ? v : isFinite(+v) ? +v : def; }

// ---- Font Info › Masters: Abschnitt „TrueType Zones / Stems“ ----
/* Handbuch (FT3-176): Deltas (Δ) und Glyphenfilter (Globus) gibt es nur am Haupt-Master; gefüllt in Akzentfarbe, sobald gesetzt */
const hasDelta = (z) => Object.values(z.deltas || {}).some((d) => Object.values(d || {}).some((v) => +v));
const ICO_D = '<svg viewBox="0 0 16 16" width="13" height="13"><path d="M8 2.5 L14 13.5 H2 Z" fill="FILL" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>';
const ICO_G = '<svg viewBox="0 0 16 16" width="13" height="13"><circle cx="8" cy="8" r="6" fill="FILL" stroke="currentColor" stroke-width="1.2"/><path d="M2 8 H14 M8 2 C5 5 5 11 8 14 M8 2 C11 5 11 11 8 14" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
function dfBtns(w, k, z, i) { if (i !== 0) return '<span></span><span></span>'; const d = hasDelta(z), f = !!(z.filter && String(z.filter).trim());
  return '<button class="pbtn ttzIco' + (d ? ' on' : '') + '" data-ttz="' + w + 'delta:' + k + '" title="Deltas: round this ' + (w === 'z' ? 'zone' : 'stem') + ' up or down at single pixel sizes">' + ICO_D.replace('FILL', d ? '#2f6fdf' : 'none') + '</button>' +
    '<button class="pbtn ttzIco' + (f ? ' on' : '') + '" data-ttz="' + w + 'flt:' + k + '" title="' + (f ? 'Filter: ' + esc(z.filter) : 'Filter: limit to some glyphs') + '">' + ICO_G.replace('FILL', f ? '#2f6fdf' : 'none') + '</button>'; }
const PPMS = []; for (let v = 6; v <= 60; v++) PPMS.push(v);
let popOff = null; function closePop() { const o = document.getElementById('ttzPop'); if (o) o.remove(); if (popOff) { document.removeEventListener('pointerdown', popOff, true); popOff = null; } }
const onOutside = (pop, fn) => setTimeout(() => { if (!pop.isConnected) return; popOff = (e) => { if (pop.contains(e.target)) return; fn(); closePop(); fiRender(); }; document.addEventListener('pointerdown', popOff, true); }, 0);
function deltaPop(btn, x) { closePop(); const P = app.font.project; const ms = P.masters || []; const pop = document.createElement('div'); pop.id = 'ttzPop'; pop.className = 'ttzPop';
  const cell = (mn, v) => { const r = +(((x.deltas || {})[mn] || {})[v] || 0); return '<button data-tzd="' + esc(mn) + '|' + v + '" class="' + (r > 0 ? 'up' : r < 0 ? 'down' : '') + '" title="' + v + ' ppm: ' + (r > 0 ? 'round up' : r < 0 ? 'round down' : 'no rounding') + '">' + (r > 0 ? '▲' : r < 0 ? '▼' : '·') + '</button>'; };
  const draw = () => { pop.innerHTML = '<div class="ttzPopH">Deltas – ' + esc(x.name) + '</div><table><thead><tr><th>PPM</th>' + ms.map((m) => '<th>' + esc(m.name) + '</th>').join('') + '</tr></thead><tbody>' + PPMS.map((v) => '<tr><td>' + v + '</td>' + ms.map((m) => '<td>' + cell(m.name, v) + '</td>').join('') + '</tr>').join('') + '</tbody></table>'; };
  draw(); document.body.appendChild(pop); const r = btn.getBoundingClientRect(); pop.style.left = Math.min(window.innerWidth - pop.offsetWidth - 8, r.left) + 'px'; pop.style.top = Math.max(8, Math.min(window.innerHeight - pop.offsetHeight - 8, r.bottom + 4)) + 'px';
  pop.addEventListener('click', (e) => { const b = e.target.closest('[data-tzd]'); if (!b) return; e.stopPropagation(); const [mn, v] = b.dataset.tzd.split('|'); const D = (x.deltas = x.deltas || {}); const row = (D[mn] = D[mn] || {}); const cur = +(row[v] || 0);
    const nx = cur === 0 ? 1 : cur > 0 ? -1 : 0; if (nx) row[v] = nx; else delete row[v]; if (!Object.keys(row).length) delete D[mn]; if (!Object.keys(D).length) delete x.deltas; changed('font'); const st = pop.scrollTop; draw(); pop.scrollTop = st; });
  onOutside(pop, () => {}); }
function filterPop(btn, x) { closePop(); const pop = document.createElement('div'); pop.id = 'ttzPop'; pop.className = 'ttzPop ttzFlt';
  pop.innerHTML = '<div class="ttzPopH">Filter – ' + esc(x.name) + '</div><input id="ttzFltIn" spellcheck="false" placeholder="e.g. case == upper" value="' + esc(x.filter || '') + '"><div class="hint">Same conditions as in a Smart Filter, e.g. <code>name BEGINSWITH "a"</code>, <code>category == "Letter"</code>. Empty = all glyphs.</div><div class="ttzErr"></div>';
  document.body.appendChild(pop); const r = btn.getBoundingClientRect(); pop.style.left = Math.min(window.innerWidth - 340, r.left) + 'px'; pop.style.top = (r.bottom + 4) + 'px'; const inp = pop.querySelector('input'); inp.focus();
  const apply = () => { const v = inp.value.trim(); const er = v && predicateError(v); pop.querySelector('.ttzErr').textContent = er ? String(er) : ''; if (er) return false; if (v) x.filter = v; else delete x.filter; changed('font'); return true; };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { if (apply()) { closePop(); fiRender(); } } else if (e.key === 'Escape') { closePop(); } });
  onOutside(pop, apply); }
function sect(p, m, i) {
  const Z = m.ttZones, S = m.ttStems; const btn = (a, t, l) => '<button class="pbtn" data-ttz="' + a + '" title="' + t + '">' + l + '</button>';
  let h = '<div class="fiSec ttzSect"><h3>TrueType Zones</h3>' + btn('zadd', 'Add a TrueType zone', '+') + btn('zps', 'Get PS zones: copy the alignment zones from Metrics', 'Get PS zones') + (Z ? btn('zclear', 'Remove the TrueType zones (the alignment zones from Metrics apply again)', 'Use Metrics') : '') + '</div>';
  if (!Z) h += '<div class="hint">No TrueType zones: TrueType hints use the alignment zones from Metrics (' + psZones(m.name).map((z) => z.name).join(', ') + ').</div>';
  else h += '<div class="fiTable ttz"><div class="fiTh"><span>Name</span><span>Position</span><span>Size</span><span>Align</span><span></span><span></span><span></span></div>' + Z.map((z, k) => '<div class="fiTr"><input data-ttzf="z:' + k + ':name" value="' + esc(z.name) + '" spellcheck="false"><input data-ttzf="z:' + k + ':position" value="' + esc(z.position) + '"><input data-ttzf="z:' + k + ':size" value="' + esc(z.size) + '" title="Positive = top zone, negative = bottom zone"><select data-ttzf="z:' + k + ':align"><option value="">–</option>' + Z.map((o, j) => (j === k ? '' : '<option' + (z.align === o.name ? ' selected' : '') + '>' + esc(o.name) + '</option>')).join('') + '</select>' + dfBtns('z', k, z, i) + '<button class="pbtn" data-ttz="zdel:' + k + '" title="Remove this zone">−</button></div>').join('') + '</div>';
  h += '<div class="fiSec ttzSect"><h3>TrueType Stems</h3>' + btn('sadd:0', 'Add a stem in x direction (vertical stems)', '+ X') + btn('sadd:1', 'Add a stem in y direction (horizontal stems)', '+ Y') + btn('sps', 'Get PS stems: copy the stems of this master', 'Get PS stems') + '</div>';
  if (!S) h += '<div class="hint">No TrueType stems: TrueType hints use the stems of this master.</div>';
  else h += '<div class="fiTable tts">' + S.map((z, k) => '<div class="fiTr"><button class="pbtn" data-ttz="sdir:' + k + '" title="' + (z.horizontal ? 'Y direction (horizontal stem)' : 'X direction (vertical stem)') + ' – click to switch">' + (z.horizontal ? '⇅' : '⇄') + '</button><input data-ttzf="s:' + k + ':name" value="' + esc(z.name) + '" spellcheck="false"><input data-ttzf="s:' + k + ':width" value="' + esc(z.width) + '">' + dfBtns('s', k, z, i) + '<button class="pbtn" data-ttz="sdel:' + k + '" title="Remove this stem">−</button></div>').join('') + '</div>';
  const mc = m.masterColor; const hex = mc ? '#' + mc.slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('') : '#17171a';
  h += '<div class="fiSec mcSect"><h3>Master Color</h3><input type="color" data-ttzf="mc" value="' + hex + '" title="Color of the inactive glyphs of this master in the Edit view">' + (mc ? btn('mcclear', 'Use the default color again', 'Default') : '') + '</div>';
  return h + '<div class="hint">Snap hints in a zone are flattened to the zone below the overshoot suppression size; Stem hints use the stem chosen in their Info box.</div>';
}
const curM = () => { const el = document.querySelector('.fiSplit .sel, [data-sel-m].on'); const P = app.font.project; const i = el ? +(el.dataset.selM ?? el.dataset.sel ?? 0) : 0; return P.masters[i] || P.masters[0]; };
function masterOfEvent(e) { const inp = e.target.closest('.fiMain') && e.target.closest('.fiMain').querySelector('[data-m]'); const P = app.font.project; return inp ? P.masters[+inp.dataset.m] : curM(); }
function onClick(e) {
  const b = e.target.closest('[data-ttz]'); if (!b) return; const m = masterOfEvent(e); if (!m) return; const [a, k] = b.dataset.ttz.split(':'); e.stopPropagation();
  if (a === 'zdelta' || a === 'sdelta' || a === 'zflt' || a === 'sflt') { const x = (a[0] === 'z' ? m.ttZones : m.ttStems)[+k]; if (x) (a.endsWith('flt') ? filterPop : deltaPop)(b, x); return; }
  if (a === 'zps') m.ttZones = psZones(m.name);
  else if (a === 'zclear') delete m.ttZones;
  else if (a === 'zadd') { m.ttZones = m.ttZones || psZones(m.name); m.ttZones.push({ name: 'zone' + m.ttZones.length, position: 0, size: 16 }); }
  else if (a === 'zdel') { m.ttZones.splice(+k, 1); }
  else if (a === 'sps') m.ttStems = psStems(m.name);
  else if (a === 'sadd') { m.ttStems = m.ttStems || []; m.ttStems.push({ horizontal: +k, name: 'Stem:' + m.ttStems.length, width: 80 }); }
  else if (a === 'sdel') { m.ttStems.splice(+k, 1); if (!m.ttStems.length) delete m.ttStems; }
  else if (a === 'mcclear') delete m.masterColor;
  else if (a === 'sdir') { const s = m.ttStems[+k]; s.horizontal = s.horizontal ? 0 : 1; }
  changed('font'); fiRender();
}
function onChange(e) {
  const t = e.target.closest('[data-ttzf]'); if (!t) return; const m = masterOfEvent(e); if (!m) return;
  if (t.dataset.ttzf === 'mc') { const v = t.value; m.masterColor = [1, 3, 5].map((k) => parseInt(v.slice(k, k + 2), 16)).concat(255); changed('font'); fiRender(); return; }
  const [w, k, f] = t.dataset.ttzf.split(':'); const L = w === 'z' ? m.ttZones : m.ttStems; const x = L && L[+k]; if (!x) return;
  if (f === 'name') x.name = t.value.trim() || x.name; else if (f === 'align') { if (t.value) x.align = t.value; else delete x.align; } else x[f] = +t.value || 0; changed('font');
}
export function registerTTZones() {
  import('./fontinfo.js').then((F) => { F.fiHooks.masterSects.push(sect); fiRender = F.fiRender; });
  document.addEventListener('click', onClick, true); document.addEventListener('change', onChange, true);
}

// ---- gemeinsame Einstellungen für Export (ttinstruct.js) und Vorschau (ttsim.js) ----
export function ttContext(master) {
  const m = pmOf(master); const P = app.font.project;
  const fuzz = m.ttBlueFuzz != null ? m.ttBlueFuzz : ttParam('TTFBlueFuzz', 1);
  const main = (P.masters || [])[0] || {}; const mz = main.ttZones || [], msd = main.ttStems || []; const mn = m.name;
  const fromMain = (L, x, k) => L.find((y) => y.name === x.name) || L[k] || {}; /* Filter + Deltas gelten laut Handbuch vom Haupt-Master aus */
  /* Familienzonen (Handbuch): TTFZones als Schrift-Parameter, gleiche Anzahl wie im Master; gelten bis TTFFamilyZonesThreshold ppem */
  const fz = (() => { const v = ttParam('TTFZones', null); return Array.isArray(v) ? v : null; })();
  const zones = ttZones(master).map((z, k) => { const o = fromMain(mz, z, k); const f = fz && fz[k]; const fp = f && typeof f === 'object' ? +(f.position ?? f.pos) : NaN; return { name: z.name, pos: +z.position || 0, size: +z.size || 0, filter: o.filter || null, deltas: (o.deltas || {})[mn] || null, ...(z.align || o.align ? { align: z.align || o.align } : {}), ...(isFinite(fp) ? { fpos: fp } : {}) }; });
  const S0 = ttStems(master); const S = S0 && S0.map((z, k) => { const o = fromMain(msd, z, k); return { ...z, filter: o.filter || null, deltas: (o.deltas || {})[mn] || null }; });
  const ps = psStems(master);
  return { zones, fuzz, ovs: ttParam('TTFOvershootSuppressionBelowPPM', 0), thr: ttParam('TTFZoneRoundingThreshold', 0.09375), minDist: ttParam('TTFMinimumDistance', 0.25), famThr: ttParam('TTFFamilyZonesThreshold', 0), noDiag: (() => { const v = ttParam('TTFDontPreserveDiagonals', 0); return !!v && v !== '0'; })(), gasp: ttParam('gasp Table', null),
    stemVal: (k) => { const L = S || ps; const x = L[k]; return x ? +x.width || 0 : 0; }, stems: S || ps, upm: +P.unitsPerEm || 1000 };
}
// Zone eines Snap-Punkts: benannt (h.zone), keine ('-') oder automatisch die Zone, in der der Punkt liegt
export const forGlyph = (x, gname) => !x.filter || !gname || (() => { try { return predicateMatches(x.filter, glyphProps(gname)); } catch (e) { return true; } })();
export function zoneFor(ctx, h, y, gname) {
  if (h.zone === '-') return null; if (h.zone) return ctx.zones.find((z) => z.name === h.zone && forGlyph(z, gname)) || null;
  const f = ctx.fuzz || 0; return ctx.zones.find((z) => forGlyph(z, gname) && (z.size >= 0 ? y >= z.pos - f && y <= z.pos + z.size + f : y <= z.pos + f && y >= z.pos + z.size - f)) || null;
}
export const zoneThr = (ctx, z) => (z.pos > 0 ? ctx.thr * (z.name === 'xHeight' ? 2 : 1) : 0);
