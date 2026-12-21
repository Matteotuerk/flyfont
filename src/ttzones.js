// Ductus – TrueType-Zonen und -Stämme je Master (wie die Glyphs-Parameter TTFZones / TTFStems) und die Schrift-Parameter
// TTFOvershootSuppressionBelowPPM, TTZoneRoundingThreshold, TTMinimumDistance, TTFBlueFuzz, gasp Table.
// Zone: { name, position, size } (size > 0 oben, < 0 unten; „xHeight“ rundet leichter auf); Stamm: { horizontal, name, width }.
// Ohne eigene Liste gelten wie in Glyphs die Alignment Zones aus Metrics bzw. die Stämme des Masters.
// Unbekannte Schlüssel (align, Deltas, Filter) bleiben beim Speichern erhalten.
import { app, changed } from './app.js';
import { zonesOf, ZONE_KEYS } from './glyphsio.js';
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
export function ttParam(name, def) { const x = (app.font.project.customParams || []).find((c) => c && c.name === name && !c.disabled); if (!x) return def; const v = x.value; return typeof v === 'object' ? v : isFinite(+v) ? +v : def; }

// ---- Font Info › Masters: Abschnitt „TrueType Zones / Stems“ ----
function sect(p, m, i) {
  const Z = m.ttZones, S = m.ttStems; const btn = (a, t, l) => '<button class="pbtn" data-ttz="' + a + '" title="' + t + '">' + l + '</button>';
  let h = '<div class="fiSec ttzSect"><h3>TrueType Zones</h3>' + btn('zadd', 'Add a TrueType zone', '+') + btn('zps', 'Get PS zones: copy the alignment zones from Metrics', 'Get PS zones') + (Z ? btn('zclear', 'Remove the TrueType zones (the alignment zones from Metrics apply again)', 'Use Metrics') : '') + '</div>';
  if (!Z) h += '<div class="hint">No TrueType zones: TrueType hints use the alignment zones from Metrics (' + psZones(m.name).map((z) => z.name).join(', ') + ').</div>';
  else h += '<div class="fiTable ttz"><div class="fiTh"><span>Name</span><span>Position</span><span>Size</span><span>Align</span><span></span></div>' + Z.map((z, k) => '<div class="fiTr"><input data-ttzf="z:' + k + ':name" value="' + esc(z.name) + '" spellcheck="false"><input data-ttzf="z:' + k + ':position" value="' + esc(z.position) + '"><input data-ttzf="z:' + k + ':size" value="' + esc(z.size) + '" title="Positive = top zone, negative = bottom zone"><select data-ttzf="z:' + k + ':align"><option value="">–</option>' + Z.map((o, j) => (j === k ? '' : '<option' + (z.align === o.name ? ' selected' : '') + '>' + esc(o.name) + '</option>')).join('') + '</select><button class="pbtn" data-ttz="zdel:' + k + '" title="Remove this zone">−</button></div>').join('') + '</div>';
  h += '<div class="fiSec ttzSect"><h3>TrueType Stems</h3>' + btn('sadd:0', 'Add a stem in x direction (vertical stems)', '+ X') + btn('sadd:1', 'Add a stem in y direction (horizontal stems)', '+ Y') + btn('sps', 'Get PS stems: copy the stems of this master', 'Get PS stems') + '</div>';
  if (!S) h += '<div class="hint">No TrueType stems: TrueType hints use the stems of this master.</div>';
  else h += '<div class="fiTable tts">' + S.map((z, k) => '<div class="fiTr"><button class="pbtn" data-ttz="sdir:' + k + '" title="' + (z.horizontal ? 'Y direction (horizontal stem)' : 'X direction (vertical stem)') + ' – click to switch">' + (z.horizontal ? '⇅' : '⇄') + '</button><input data-ttzf="s:' + k + ':name" value="' + esc(z.name) + '" spellcheck="false"><input data-ttzf="s:' + k + ':width" value="' + esc(z.width) + '"><button class="pbtn" data-ttz="sdel:' + k + '" title="Remove this stem">−</button></div>').join('') + '</div>';
  const mc = m.masterColor; const hex = mc ? '#' + mc.slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('') : '#17171a';
  h += '<div class="fiSec mcSect"><h3>Master Color</h3><input type="color" data-ttzf="mc" value="' + hex + '" title="Color of the inactive glyphs of this master in the Edit view">' + (mc ? btn('mcclear', 'Use the default color again', 'Default') : '') + '</div>';
  return h + '<div class="hint">Snap hints in a zone are flattened to the zone below the overshoot suppression size; Stem hints use the stem chosen in their Info box.</div>';
}
const curM = () => { const el = document.querySelector('.fiSplit .sel, [data-sel-m].on'); const P = app.font.project; const i = el ? +(el.dataset.selM ?? el.dataset.sel ?? 0) : 0; return P.masters[i] || P.masters[0]; };
function masterOfEvent(e) { const inp = e.target.closest('.fiMain') && e.target.closest('.fiMain').querySelector('[data-m]'); const P = app.font.project; return inp ? P.masters[+inp.dataset.m] : curM(); }
function onClick(e) {
  const b = e.target.closest('[data-ttz]'); if (!b) return; const m = masterOfEvent(e); if (!m) return; const [a, k] = b.dataset.ttz.split(':'); e.stopPropagation();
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
  const zones = ttZones(master).map((z) => ({ name: z.name, pos: +z.position || 0, size: +z.size || 0 }));
  const S = ttStems(master);
  const ps = psStems(master);
  return { zones, fuzz, ovs: ttParam('TTFOvershootSuppressionBelowPPM', 0), thr: ttParam('TTZoneRoundingThreshold', 0.09375), minDist: ttParam('TTMinimumDistance', 0.25), gasp: ttParam('gasp Table', null),
    stemVal: (k) => { const L = S || ps; const x = L[k]; return x ? +x.width || 0 : 0; }, stems: S || ps, upm: +P.unitsPerEm || 1000 };
}
// Zone eines Snap-Punkts: benannt (h.zone), keine ('-') oder automatisch die Zone, in der der Punkt liegt
export function zoneFor(ctx, h, y) {
  if (h.zone === '-') return null; if (h.zone) return ctx.zones.find((z) => z.name === h.zone) || null;
  const f = ctx.fuzz || 0; return ctx.zones.find((z) => (z.size >= 0 ? y >= z.pos - f && y <= z.pos + z.size + f : y <= z.pos + f && y >= z.pos + z.size - f)) || null;
}
export const zoneThr = (ctx, z) => (z.pos > 0 ? ctx.thr * (z.name === 'xHeight' ? 2 : 1) : 0);
