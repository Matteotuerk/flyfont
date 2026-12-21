// Ductus – Dateiformat der zusätzlichen TrueType-Anweisungen (wie Glyphs-Hints TTInterpolate / TTDelta):
// Interpolate: origin/target = Bezugspunkte, other1 = der eingepasste Punkt. Delta: origin = Punkt,
// settings = { ppem: Verschiebung in Pixeln } (Achtelpixel-Schritte).
export function readTTExtra(h, ref) {
  if (h.type === 'TTInterpolate' && h.origin && h.target && h.other1 && Object.keys(h).every((k) => ['horizontal', 'origin', 'target', 'other1', 'type'].includes(k))) {
    const o = ref(h.origin), t = ref(h.target), p = ref(h.other1); if (o && t && p) return { tt: 'ip', h: !!+h.horizontal, o, t, p };
  }
  if (h.type === 'TTShift' && h.origin && h.target && Object.keys(h).every((k) => ['horizontal', 'origin', 'target', 'type'].includes(k))) {
    const o = ref(h.origin), t = ref(h.target); if (o && t) return { tt: 'shift', h: !!+h.horizontal, o, t };
  }
  if (h.type === 'TTDelta' && h.origin && h.settings && typeof h.settings === 'object' && Object.keys(h).every((k) => ['horizontal', 'origin', 'settings', 'type'].includes(k))) {
    const o = ref(h.origin); const d = {}; for (const [k, v] of Object.entries(h.settings)) if (+k > 0 && isFinite(+v)) d[+k] = +v; if (o && Object.keys(d).length) return { tt: 'delta', h: !!+h.horizontal, o, d };
  }
  return null;
}
export function writeTTExtra(h, pt) {
  const o = pt(h.o); if (!o) return null;
  if (h.tt === 'ip') { const t = pt(h.t), p = pt(h.p); if (!t || !p) return null; const x = {}; if (h.h) x.horizontal = 1; x.origin = o; x.other1 = p; x.target = t; x.type = 'TTInterpolate'; return x; }
  if (h.tt === 'shift') { const t = pt(h.t); if (!t) return null; const x = {}; if (h.h) x.horizontal = 1; x.origin = o; x.target = t; x.type = 'TTShift'; return x; }
  if (h.tt === 'delta') { const x = {}; if (h.h) x.horizontal = 1; x.origin = o; x.settings = Object.fromEntries(Object.entries(h.d || {}).map(([k, v]) => [String(k), v])); x.type = 'TTDelta'; return x; }
  return null;
}
