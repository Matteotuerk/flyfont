// Interpolation über mehrere Achsen (Gewicht, Breite, …) nach dem Verfahren von OpenType-Variationen
// (Regionen + Delta-Gewichte wie fontTools.varLib.models.VariationModel). Mit einer Achse ergibt das
// genau die stückweise lineare Interpolation zwischen den Nachbar-Mastern.

export function locsOf(m) {
  if (!m) return null;
  if (Array.isArray(m)) return m.map(Number);
  if (Array.isArray(m.locs) && m.locs.length) return m.locs.map(Number);
  return m.loc == null ? null : [+m.loc];
}
// Parameter „Virtual Master“ (Glyphs 3): zusätzliche Orte im Designraum, z. B. für eine Achse, die nur einige Glyphen
// über Zwischen-Ebenen nutzen. Wert: [{Axis, Location}] (mehrere Parameter = mehrere virtuelle Master).
// Ergebnis: [{ label, locs }] mit vollständigen Koordinaten (fehlende Achsen = erster Master).
export function virtualMasters(project) {
  const axes = (project && project.axes) || []; const ms = (project && project.masters) || []; if (!axes.length || !ms.length) return [];
  const base = locsOf(ms[0]).slice(); while (base.length < axes.length) base.push(0);
  return ((project.customParams || []).filter((x) => x && x.name === 'Virtual Master' && !x.disabled)).map((x) => {
    const v = Array.isArray(x.value) ? x.value : []; const l = base.slice(0, axes.length); const parts = [];
    for (const e of v) { if (!e) continue; const n = e.Axis ?? e.axis, loc = e.Location ?? e.location; const i = axes.findIndex((a) => a.name === n || (a.tag || '').trim() === String(n).trim()); if (i >= 0 && loc != null && !isNaN(+loc)) { l[i] = +loc; parts.push((axes[i].name || axes[i].tag) + ' ' + +loc); } }
    return parts.length ? { label: parts.join(', '), locs: l } : null;
  }).filter(Boolean);
}
export function isMultiAxis(project) { return !!(project && project.axes && project.axes.length > 1); }

function supportScalar(loc, support) {
  let s = 1;
  for (const ax in support) {
    const [lo, pk, hi] = support[ax]; if (pk === 0) continue;
    const v = loc[ax] || 0;
    if (v === pk) continue;
    if (v <= lo || hi <= v) return 0;
    s *= v < pk ? (v - lo) / (pk - lo) : (v - hi) / (pk - hi);
  }
  return s;
}

// Achsen normalisieren: Standard = 0, kleinster Wert = -1, größter = +1
export function makeNormalizer(sourceLocs, defLoc) {
  const n = defLoc.length, mins = [], maxs = [];
  for (let a = 0; a < n; a++) { const vs = sourceLocs.map((l) => +(l[a] !== undefined ? l[a] : defLoc[a])); mins.push(Math.min(...vs)); maxs.push(Math.max(...vs)); }
  return (loc) => {
    const o = {};
    for (let a = 0; a < n; a++) {
      let v = +(loc[a] !== undefined ? loc[a] : defLoc[a]); const d = +defLoc[a];
      v = Math.max(mins[a], Math.min(maxs[a], v));
      const r = v === d ? 0 : v < d ? (v - d) / ((d - mins[a]) || 1) : (v - d) / ((maxs[a] - d) || 1);
      if (r) o[a] = Math.max(-1, Math.min(1, r));
    }
    return o;
  };
}

export class VariationModel {
  // locations: normalisierte Orte als {achsIndex: wert} (0-Werte weggelassen); einer muss {} sein
  constructor(locations) {
    const key = (l) => JSON.stringify(Object.keys(l).sort().map((k) => [k, l[k]]));
    const seen = new Set();
    for (const l of locations) { const k = key(l); if (seen.has(k)) throw new Error('Doppelter Ort im Variationsmodell'); seen.add(k); }
    const axisPoints = {};
    for (const l of locations) { const ks = Object.keys(l); if (ks.length !== 1) continue; (axisPoints[ks[0]] = axisPoints[ks[0]] || new Set([0])).add(l[ks[0]]); }
    const sign = (v) => (v < 0 ? -1 : v > 0 ? 1 : 0);
    const sortKey = (l) => {
      const ks = Object.keys(l).sort((a, b) => a - b);
      const onPt = ks.filter((a) => axisPoints[a] && axisPoints[a].has(l[a])).length;
      return [ks.length, -onPt, ...ks.map(Number), ...ks.map((a) => sign(l[a])), ...ks.map((a) => Math.abs(l[a]))];
    };
    const cmp = (x, y) => { const a = sortKey(x), b = sortKey(y); for (let i = 0; i < Math.max(a.length, b.length); i++) { const u = a[i] === undefined ? -Infinity : a[i], v = b[i] === undefined ? -Infinity : b[i]; if (u !== v) return u < v ? -1 : 1; } return 0; };
    const order = locations.map((l, i) => i).sort((i, j) => cmp(locations[i], locations[j]));
    this.order = order; // sortierter Index -> ursprünglicher Index
    this.locations = order.map((i) => locations[i]);
    // Regionen
    const minV = {}, maxV = {};
    for (const l of this.locations) for (const a in l) { minV[a] = Math.min(l[a], minV[a] ?? l[a]); maxV[a] = Math.max(l[a], maxV[a] ?? l[a]); }
    const regions = this.locations.map((l) => { const r = {}; for (const a in l) r[a] = l[a] > 0 ? [0, l[a], maxV[a]] : [minV[a], l[a], 0]; return r; });
    this.supports = [];
    regions.forEach((region, i) => {
      const axes = Object.keys(region).sort().join();
      for (const prev of regions.slice(0, i)) {
        if (Object.keys(prev).sort().join() !== axes) continue;
        let relevant = true;
        for (const a in region) { const [lo, pk, hi] = region[a]; const pv = prev[a][1]; if (!(pv === pk || (lo < pv && pv < hi))) { relevant = false; break; } }
        if (!relevant) continue;
        let best = {}, bestRatio = -1;
        for (const a in prev) {
          const val = prev[a][1]; const [lo, pk, hi] = region[a]; let nl = lo, nu = hi, ratio;
          if (val < pk) { nl = val; ratio = (val - pk) / (lo - pk); } else if (pk < val) { nu = val; ratio = (val - pk) / (hi - pk); } else continue;
          if (ratio > bestRatio) { best = {}; bestRatio = ratio; }
          if (ratio === bestRatio) best[a] = [nl, pk, nu];
        }
        for (const a in best) region[a] = best[a];
      }
      this.supports.push(region);
    });
    this.deltaWeights = this.locations.map((l, i) => { const w = {}; for (let j = 0; j < i; j++) { const s = supportScalar(l, this.supports[j]); if (s) w[j] = s; } return w; });
  }
  // Gewicht jedes (ursprünglichen) Masters an einem normalisierten Ort
  masterScalars(loc) {
    const out = this.supports.map((s) => supportScalar(loc, s));
    for (let i = this.deltaWeights.length - 1; i >= 0; i--) for (const j in this.deltaWeights[i]) out[j] -= out[i] * this.deltaWeights[i][j];
    const res = new Array(out.length); this.order.forEach((orig, sortedIdx) => { res[orig] = out[sortedIdx]; });
    return res;
  }
  // Deltas je Region (sortierte Reihenfolge) aus Master-Werten (ursprüngliche Reihenfolge)
  deltas(values, add = (a, b, f) => a + b * f) {
    const vals = this.order.map((i) => values[i]); const out = [];
    vals.forEach((v, i) => { let d = v; for (const j in this.deltaWeights[i]) d = add(d, out[j], -this.deltaWeights[i][j]); out.push(d); });
    return out;
  }
}

const cache = new Map();
/* Font Info › Other › Font Type (Handbuch): „Default“ = Multiple-Master-Modell mit dem niedrigsten Eckpunkt als Ursprung,
   „Variable“ = Modell der variablen Schrift (Ursprung = Variable Font Origin bzw. erster Master). Auf vollen Gittern rechnen beide gleich. */
let interpMode = 'default';
export function setInterpolationMode(m) { interpMode = m === 'variable' ? 'variable' : 'default'; }
function mmOrigin(srcLocs) { const n = Math.max(...srcLocs.map((l) => l.length)); const lo = [], hi = []; for (let a = 0; a < n; a++) { const v = srcLocs.map((l) => +l[a] || 0); lo.push(Math.min(...v)); hi.push(Math.max(...v)); }
  let best = 0, bs = Infinity; srcLocs.forEach((l, i) => { let sc = 0; for (let a = 0; a < n; a++) sc += hi[a] > lo[a] ? ((+l[a] || 0) - lo[a]) / (hi[a] - lo[a]) : 0; if (sc < bs - 1e-9) { bs = sc; best = i; } }); return best; }
// Gewichte der Quellen (je [werte…]) für den Zielort; Quelle defIdx ist der Ursprung
export function sourceWeights(srcLocs, target, defIdx = 0) {
  if (interpMode === 'default' && srcLocs.length > 2 && Math.max(...srcLocs.map((l) => (l || []).length)) > 1) defIdx = mmOrigin(srcLocs);
  const def = srcLocs[defIdx];
  const k = JSON.stringify([srcLocs, target, defIdx, interpMode]);
  if (cache.has(k)) return cache.get(k);
  const nz = makeNormalizer(srcLocs, def);
  const locs = srcLocs.map(nz);
  // doppelte Orte zusammenfassen (erste gewinnt)
  const uniq = [], map = [];
  const key = (l) => JSON.stringify(Object.keys(l).sort().map((a) => [a, l[a]]));
  const seen = new Map();
  locs.forEach((l, i) => { const kk = key(l); if (seen.has(kk)) map.push(-1); else { seen.set(kk, uniq.length); map.push(uniq.length); uniq.push(l); } });
  if (!seen.has('[]')) { uniq.push({}); } // sollte nicht vorkommen
  const model = new VariationModel(uniq);
  const sc = model.masterScalars(nz(target));
  const w = map.map((u) => (u < 0 ? 0 : sc[u] || 0));
  if (cache.size > 5000) cache.clear();
  cache.set(k, w);
  return w;
}

// Achsen-Zuordnung aus dem Parameterwert {Tag: {User: Design}}; Achsen ohne Eintrag behalten base
export function mappingsFromParam(value, axes, base) { const out = (base || []).slice(); let any = false; (axes || []).forEach((ax, a) => { const m = value && value[ax.tag]; if (m && typeof m === 'object' && Object.keys(m).length) { out[a] = Object.keys(m).map((u) => [+u, +m[u]]).sort((x, y) => x[0] - y[0]); any = true; } }); return any || (base || []).length ? out : undefined; }
