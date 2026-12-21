// Ductus – Dateiformat der TrueType-Anweisungen (Glyphs-Hints TTSnap/TTStem/TTShift/TTInterpolate/TTDelta, wie im
// Glyphs-3-Format beschrieben): horizontal = 1 heißt y-Richtung; options = Rundung (0 Round, 1 Up, 2 Down, 4 None,
// +128 Triple-Gruppe); stem = gewählter Stamm (Index in den Stämmen der Schriftinfo, −1 = keiner);
// Interpolate: origin/target = Bezugspunkte, other1 = der eingepasste Punkt;
// Delta: settings = { deltaV|deltaH = { "{Ort}" = { "ppem" = Achtelpixel } } }. Glyphs 2 schrieb TTAnchor statt TTSnap.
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
export function readTTZones(d, font) {
  (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; if (!m) return; for (const c of fm.customParameters || []) {
    if (c.name === 'TTFZones' && Array.isArray(c.value)) m.ttZones = c.value.map((z) => ({ ...z, position: +z.position || 0, size: +z.size || 0 }));
    if (c.name === 'TTFStems' && Array.isArray(c.value)) m.ttStems = c.value.map((z) => ({ ...z, horizontal: +z.horizontal ? 1 : 0, width: +z.width || 0 }));
    if (c.name === 'TTFBlueFuzz') m.ttBlueFuzz = +c.value;
    if (c.name === 'Master Color' && Array.isArray(c.value)) m.masterColor = c.value.map(Number); } });
}
// Glyphs-Parameter „Master Color“ (r, g, b, a je 0–255) ↔ CSS-Farbe
export const mcCss = (v) => (Array.isArray(v) && v.length >= 3 ? 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + (v.length > 3 ? +v[3] / 255 : 1) + ')' : null);
export function writeTTZones(d, font) {
  (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; if (!m) return; const cp = (fm.customParameters || []).filter((c) => !/^(TTFZones|TTFStems|TTFBlueFuzz)$/.test(c.name));
    if (m.ttStems) cp.push({ name: 'TTFStems', value: m.ttStems.map((z) => ({ ...z })) });
    if (m.ttZones) cp.push({ name: 'TTFZones', value: m.ttZones.map((z) => ({ ...z })) });
    if (m.ttBlueFuzz != null) cp.push({ name: 'TTFBlueFuzz', value: m.ttBlueFuzz });
    { const k = cp.findIndex((c) => c.name === 'Master Color'); if (m.masterColor) { const c = { name: 'Master Color', value: m.masterColor.slice() }; if (k >= 0) cp[k] = c; else cp.push(c); } else if (k >= 0) cp.splice(k, 1); }
    if (cp.length) fm.customParameters = cp; else delete fm.customParameters; });
}

