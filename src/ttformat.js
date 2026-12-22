// Ductus – Dateiformat der TrueType-Anweisungen (Glyphs-Hints TTSnap/TTStem/TTShift/TTInterpolate/TTDelta, wie im
// Glyphs-3-Format beschrieben): horizontal = 1 heißt y-Richtung; options = Rundung (0 Round, 1 Up, 2 Down, 4 None,
// +128 Triple-Gruppe); stem = gewählter Stamm (Index in den Stämmen der Schriftinfo, −1 = keiner);
// Interpolate: origin/target = Bezugspunkte, other1 = der eingepasste Punkt;
// Delta: settings = { deltaV|deltaH = { "{Ort}" = { "ppem" = Achtelpixel } } }. Glyphs 2 schrieb TTAnchor statt TTSnap.
import { parsePlist, stringifyPlist } from '../engine/glyphsfile.js';
const BASE = ['horizontal', 'origin', 'type', 'options', 'stem'];
const only = (h, extra) => Object.keys(h).every((k) => BASE.includes(k) || extra.includes(k));
const LOC0 = '{0, 0, 0, 0, 0, 0}';
function common(h, x) {
  if (h.options != null && isFinite(+h.options) && +h.options) x.round = +h.options;
  if (h.stem != null && isFinite(+h.stem)) x.stem = +h.stem;
  return x;
}
function readDelta(s) {
  // Glyphs: { deltaV = { "{Ort}" = { "ppem" = Achtel } } }; ältere Ductus-Dateien: { ppem: Pixel }
  const d = {}; let loc = null;
  for (const key of ['deltaV', 'deltaH']) {
    const byLoc = s[key]; if (!byLoc || typeof byLoc !== 'object') continue; const locs = Object.keys(byLoc); if (locs.length !== 1) return null;
    loc = locs[0]; for (const [k, v] of Object.entries(byLoc[loc] || {})) if (+k > 0 && isFinite(+v)) d[+k] = +v / 8;
    return Object.keys(d).length ? { d, loc, key } : null;
  }
  for (const [k, v] of Object.entries(s)) { if (!(+k > 0) || !isFinite(+v)) return null; d[+k] = +v; }
  return Object.keys(d).length ? { d, loc: null, key: null } : null;
}
export function readTTExtra(h, ref) {
  const H = !!+h.horizontal;
  if ((h.type === 'TTSnap' || h.type === 'TTAnchor') && h.origin && only(h, ['name'])) { const o = ref(h.origin); if (o) { const x = common(h, { tt: 'anchor', h: H, o }); if (h.name != null) x.zone = String(h.name); return x; } }
  if (h.type === 'TTStem' && h.origin && h.target && only(h, ['target'])) { const o = ref(h.origin), t = ref(h.target); if (o && t) return common(h, { tt: 'stem', h: H, o, t }); }
  if (h.type === 'TTInterpolate' && h.origin && h.target && h.other1 && only(h, ['target', 'other1'])) {
    const o = ref(h.origin), t = ref(h.target), p = ref(h.other1); if (o && t && p) return common(h, { tt: 'ip', h: H, o, t, p });
  }
  if (h.type === 'TTShift' && h.origin && h.target && only(h, ['target'])) { const o = ref(h.origin), t = ref(h.target); if (o && t) return common(h, { tt: 'shift', h: H, o, t }); }
  if (h.type === 'TTDelta' && h.origin && h.settings && typeof h.settings === 'object' && only(h, ['settings'])) {
    const o = ref(h.origin); const r = readDelta(h.settings); if (o && r) { const x = common(h, { tt: 'delta', h: H, o, d: r.d }); if (r.loc && r.loc !== LOC0) x.loc = r.loc; if (r.key && (r.key === 'deltaV') !== H) x.dk = r.key; return x; }
  }
  return null;
}
export function writeTTExtra(h, pt, v3 = true) {
  const o = pt(h.o); if (!o) return null; const x = {}; if (h.h) x.horizontal = 1;
  const fin = (type) => { if (h.round) x.options = h.round; if (h.tt === 'anchor' && h.zone) x.name = h.zone; if (h.stem != null) x.stem = h.stem; x.type = type; return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])); }; // Glyphs schreibt Schlüssel alphabetisch
  if (h.tt === 'anchor') { x.origin = o; return fin(v3 ? 'TTSnap' : 'TTAnchor'); }
  if (h.tt === 'stem') { const t = pt(h.t); if (!t) return null; x.origin = o; x.target = t; return fin('TTStem'); }
  if (h.tt === 'ip') { const t = pt(h.t), p = pt(h.p); if (!t || !p) return null; x.origin = o; x.other1 = p; x.target = t; return fin('TTInterpolate'); }
  if (h.tt === 'shift') { const t = pt(h.t); if (!t) return null; x.origin = o; x.target = t; return fin('TTShift'); }
  if (h.tt === 'delta') {
    x.origin = o; const per = Object.fromEntries(Object.entries(h.d || {}).map(([k, v]) => [String(k), Math.round(v * 8)]));
    x.settings = { [h.dk || (h.h ? 'deltaV' : 'deltaH')]: { [h.loc || LOC0]: per } }; return fin('TTDelta');
  }
  return null;
}

// ---- TTFZones / TTFStems / TTFBlueFuzz der Master (ttzones.js) lesen/schreiben ----
/* Glyphs legt Ausrichtung (alignToZone), Glyphenfilter und Deltas einer Zone/eines Stamms im Text-Wörterbuch „options“ ab.
   Bei uns: z.align, z.filter (Prädikat wie Smart Filter), z.deltas { Master-ID: { ppm: 1 auf | -1 ab } }. Unverändert → Originaltext zurück. */
const OPT = [['align', 'alignToZone'], ['filter', 'filter'], ['deltas', 'deltas']];
function optIn(z, idName) { if (typeof z.options !== 'string') return z; let o = null; try { o = parsePlist(z.options); } catch (e) { o = null; } if (!o || typeof o !== 'object') return z;
  const out = { ...z }; delete out.options; for (const [k, ok] of OPT) if (o[ok] != null) out[k] = k === 'deltas' ? remap(o[ok], idName) : o[ok]; out._opt = { text: z.options, o }; return out; }
const idName = (d, font) => { const r = {}; (d.fontMaster || []).forEach((fm, i) => { if (fm.id != null) r[fm.id] = font.project.masters[i] && font.project.masters[i].name; }); return r; };
const nameId = (d, font) => { const r = {}; (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; if (m && fm.id != null) r[m.name] = fm.id; }); return r; };
const remap = (d, mp) => { const r = {}; for (const [k, v] of Object.entries(d || {})) r[mp[k] || k] = v; return r; };
function optOut(z, nameId) { const out = { ...z }; const was = z._opt; delete out._opt; const o = Object.assign({}, was ? was.o : {}); for (const [k, ok] of OPT) { delete out[k]; const v = z[k]; if (v == null || v === '' || (typeof v === 'object' && !Object.keys(v).length)) delete o[ok]; else o[ok] = k === 'deltas' ? remap(v, nameId) : v; }
  if (!Object.keys(o).length) { delete out.options; return out; } out.options = was && JSON.stringify(o) === JSON.stringify(was.o) ? was.text : stringifyPlist(o).trimEnd(); return out; }
export function readTTZones(d, font) {
  (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; if (!m) return; for (const c of fm.customParameters || []) {
    if (c.name === 'TTFZones' && Array.isArray(c.value)) m.ttZones = c.value.map((z) => optIn({ ...z, position: +z.position || 0, size: +z.size || 0 }, idName(d, font)));
    if (c.name === 'TTFStems' && Array.isArray(c.value)) m.ttStems = c.value.map((z) => optIn({ ...z, horizontal: +z.horizontal ? 1 : 0, width: +z.width || 0 }, idName(d, font)));
    if (c.name === 'TTFBlueFuzz') m.ttBlueFuzz = +c.value;
    if (c.name === 'Master Color' && Array.isArray(c.value)) m.masterColor = c.value.map(Number); } });
}
// Glyphs-Parameter „Master Color“ (r, g, b, a je 0–255) ↔ CSS-Farbe
export const mcCss = (v) => (Array.isArray(v) && v.length >= 3 ? 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + (v.length > 3 ? +v[3] / 255 : 1) + ')' : null);
/* Master-Parameter „Master Stroke Color“ / „Master Background Color“ (Handbuch; nur Anzeige in Ductus). Werte r,g,b,a (0–255) als Liste, Text oder #hex */
export function masterParamCss(project, pm, name) { if (!pm) return null; const L = pm.customParams || ((project && project.masterParams) || {})[pm.name] || []; const c = L.find((x) => x && x.name === name && !x.disabled); if (!c) return null; const v = c.value;
  if (Array.isArray(v)) return mcCss(v.map(Number)); const s = String(v).trim(); if (/^#[0-9a-f]{3,8}$/i.test(s)) return s; const n = s.match(/-?\d+(?:\.\d+)?/g); return n && n.length >= 3 ? mcCss(n.map(Number)) : null; }
export function writeTTZones(d, font) {
  (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; if (!m) return; const cp = (fm.customParameters || []).filter((c) => !/^(TTFZones|TTFStems|TTFBlueFuzz)$/.test(c.name));
    if (m.ttStems) cp.push({ name: 'TTFStems', value: m.ttStems.map((z) => optOut(z, nameId(d, font))) });
    if (m.ttZones) cp.push({ name: 'TTFZones', value: m.ttZones.map((z) => optOut(z, nameId(d, font))) });
    if (m.ttBlueFuzz != null) cp.push({ name: 'TTFBlueFuzz', value: m.ttBlueFuzz });
    { const k = cp.findIndex((c) => c.name === 'Master Color'); if (m.masterColor) { const c = { name: 'Master Color', value: m.masterColor.slice() }; if (k >= 0) cp[k] = c; else cp.push(c); } else if (k >= 0) cp.splice(k, 1); }
    if (cp.length) fm.customParameters = cp; else delete fm.customParameters; });
}

