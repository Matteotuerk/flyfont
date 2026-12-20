import { charFromName } from './names.js';
// Schrift prüfen – sammelt Probleme wie die Warnungen in Glyphs (und etwas mehr).
// Rückgabe: [{ level: 'err'|'warn'|'info', code, glyph, msg }] – „glyph“ leer = ganze Schrift.

const LEVEL_ORDER = { err: 0, warn: 1, info: 2 };
export const CHECKS = {
  dupUnicode: ['err', 'Doppelter Unicode'],
  badName: ['err', 'Ungültiger Glyphenname'],
  missingComponent: ['err', 'Komponente fehlt'],
  incompatible: ['err', 'Master nicht kompatibel'],
  kernMissing: ['warn', 'Kerning mit fehlender Glyphe oder Gruppe'],
  emptyExported: ['warn', 'Leere Glyphe wird exportiert'],
  noSpace: ['warn', 'Leerzeichen fehlt'],
  missingExtremes: ['warn', 'Extrempunkte fehlen'],
  nearlyStraight: ['warn', 'Fast gerade Linie'],
  shortSegment: ['warn', 'Sehr kurzes Segment'],
  offGrid: ['info', 'Punkte nicht auf ganzen Einheiten'],
  direction: ['info', 'Pfadrichtung (wird beim Export korrigiert)'],
  zeroHandle: ['info', 'Einzelner Griff mit Länge 0'],
  nearMetric: ['warn', 'Punkt knapp neben einer Metriklinie'],
};
const NAME_RE = /^(?:\.notdef|\.null|[A-Za-z_][A-Za-z0-9_.\-]*)$/;
const SPACE_LIKE = /^(space|nbspace|uni00A0|uni200B|.*space.*|CR|nonmarkingreturn|uni000D|\.null)$/;

function segs(c) {
  const out = [], n = c.pts.length;
  for (let i = 0; i < n; i++) { const p = c.pts[i], q = c.pts[(i + 1) % n]; out.push({ p, q, i, curve: !(same(p.r, p.a) && same(q.l, q.a)) }); }
  return out;
}
const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Fehlen Extrempunkte? Eine Kurve hat ein Extrem in x oder y innerhalb (0,1), das nicht nahe an den Endpunkten liegt.
function curveExtremes(p0, p1, p2, p3) {
  const ts = [];
  for (let k = 0; k < 2; k++) {
    const a = -p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k], b = 2 * (p0[k] - 2 * p1[k] + p2[k]), c = p1[k] - p0[k];
    // Ableitung / 3 = a t² + b t + c
    const roots = [];
    if (Math.abs(a) < 1e-9) { if (Math.abs(b) > 1e-9) roots.push(-c / b); }
    else { const d = b * b - 4 * a * c; if (d >= 0) { const s = Math.sqrt(d); roots.push((-b + s) / (2 * a), (-b - s) / (2 * a)); } }
    for (const t of roots) if (t > 0.02 && t < 0.98) ts.push({ t, axis: k });
  }
  return ts;
}
function bez(p0, p1, p2, p3, t) { const u = 1 - t; return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]); }

export function checkFont(project, result, raws, opts = {}) {
  const out = [], push = (code, glyph, msg) => out.push({ level: CHECKS[code][0], code, glyph: glyph || '', msg });
  const glyphs = (result && result.glyphs) || [];
  const names = new Set(glyphs.map((g) => g.name));
  const masters = (project.masters && project.masters.length ? project.masters : [{ name: Object.keys(((raws || [])[0] || {}).layers || { Regular: 1 })[0] }]);
  const tol = opts.straightDeg != null ? opts.straightDeg : 3;
  // Namen
  for (const g of glyphs) if (!NAME_RE.test(g.name)) push('badName', g.name, '„' + g.name + '“: nur A–Z, a–z, 0–9, Punkt, Unterstrich und Bindestrich, nicht mit Ziffer beginnen.');
  // Doppelte Unicodes (aus den Warnungen des Bauens und den Einstellungen)
  const seen = new Map();
  for (const g of glyphs) {
    const u = String((g.settings || {}).unicode || '').split(/[ ,]+/).filter(Boolean);
    if (!u.length && !g.name.includes('.')) { const ch = charFromName(g.name); if (ch) u.push(ch.codePointAt(0).toString(16).padStart(4, '0')); }
    for (const x of u) { const k = x.replace(/^U\+/i, '').toUpperCase(); if (seen.has(k) && seen.get(k) !== g.name) push('dupUnicode', g.name, 'U+' + k + ' gehört schon zu „' + seen.get(k) + '“.'); else seen.set(k, g.name); }
  }
  for (const w of (result && result.warnings) || []) { const m = /doppelt|mehrfach/i.test(w) && /([0-9A-F]{4,6})/.exec(w); if (m && !out.some((o) => o.code === 'dupUnicode' && o.msg.includes(m[1]))) push('dupUnicode', '', w); }
  // Leerzeichen
  if (!names.has('space')) push('noSpace', '', 'Es gibt keine Glyphe „space“. Ohne Leerzeichen setzen viele Programme die Schrift falsch.');
  // Komponenten
  for (const g of glyphs) for (const c of g.components || []) if (!names.has(c)) push('missingComponent', g.name, '„' + g.name + '“ verwendet „' + c + '“, das es nicht gibt.');
  // Leere exportierte Glyphen
  for (const g of glyphs) if ((g.settings || {}).export !== false && !(g.contours || []).length && !g.isComposite && !SPACE_LIKE.test(g.name) && !g.name.startsWith('_') && g.name !== '.notdef') push('emptyExported', g.name, '„' + g.name + '“ hat keine Form, wird aber exportiert.');
  // Kerning
  const groups = new Set(); for (const g of glyphs) { const s = g.settings || {}; if (s.leftGroup) groups.add('@' + s.leftGroup); if (s.rightGroup) groups.add('@' + s.rightGroup); }
  const kernOk = (t) => (t[0] === '@' ? groups.has(t) || [...groups].some((x) => x.replace(/^@(MMK_[LR]_)?/, '@') === t.replace(/^@(MMK_[LR]_)?/, '@')) : names.has(t));
  const miss = new Map();
  for (const k of project.kerning || []) for (const t of [k.left, k.right]) if (t && !kernOk(t)) { if (!miss.has(t)) miss.set(t, []); miss.get(t).push(k.left + ' ' + k.right); }
  for (const [t, pairs] of miss) push('kernMissing', '', '„' + t + '“ gibt es nicht – ' + pairs.length + ' Paar(e), z. B. ' + pairs.slice(0, 3).join(', ') + '.');
  // Kompatibilität
  if (opts.compat) for (const pr of opts.compat) push('incompatible', pr.glyph, pr.detail);
  // Pfade (pro Master-Ebene der gezeichneten Glyphen)
  const ov = +project.overshoot || 0;
  const zonesOf = (m) => [0, +(m.xHeight != null ? m.xHeight : project.xHeight) || 0, +(m.capHeight != null ? m.capHeight : project.capHeight) || 0, +(m.ascender != null ? m.ascender : project.ascender) || 0].filter((x, i, a) => a.indexOf(x) === i);
  for (const raw of raws || []) {
    for (const m of masters) {
      const L = (raw.layers || {})[m.name]; if (!L) continue;
      const tag = masters.length > 1 ? ' (' + m.name + ')' : '';
      let ext = 0, straight = 0, short = 0, grid = 0, zero = 0;
      for (const c of L.contours || []) {
        if (!c.pts || c.pts.length < 2) continue;
        for (const q of c.pts) if ([q.a, q.l, q.r].some((v) => Math.abs(v[0] - Math.round(v[0])) > 0.01 || Math.abs(v[1] - Math.round(v[1])) > 0.01)) grid++;
        for (const s of segs(c)) {
          const len = dist(s.p.a, s.q.a);
          if (len > 0 && len < 2) short++;
          if (!s.curve) {
            const ang = (Math.atan2(Math.abs(s.q.a[1] - s.p.a[1]), Math.abs(s.q.a[0] - s.p.a[0])) * 180) / Math.PI;
            if (len > 10 && ((ang > 0.05 && ang < tol) || (ang > 90 - tol && ang < 89.95))) straight++;
          } else {
            const h1 = !same(s.p.r, s.p.a), h2 = !same(s.q.l, s.q.a);
            if (h1 !== h2) zero++;
            const ex = curveExtremes(s.p.a, s.p.r, s.q.l, s.q.a);
            for (const e of ex) { const pt = bez(s.p.a, s.p.r, s.q.l, s.q.a, e.t); const k = e.axis; const ends = Math.min(Math.abs(pt[k] - s.p.a[k]), Math.abs(pt[k] - s.q.a[k])); if (ends > 1) { ext++; break; } }
          }
        }
      }
      if (ext) push('missingExtremes', raw.name, ext + ' Kurve(n) ohne Extrempunkt' + tag + '. Pfad › Extrempunkte einfügen hilft.');
      if (straight) push('nearlyStraight', raw.name, straight + ' Linie(n) knapp neben waagerecht/senkrecht (unter ' + tol + '°)' + tag + '.');
      if (short) push('shortSegment', raw.name, short + ' Segment(e) kürzer als 2 Einheiten' + tag + '.');
      if (grid) push('offGrid', raw.name, grid + ' Punkt(e) mit Nachkommastellen' + tag + '.');
      if (zero) push('zeroHandle', raw.name, zero + ' Kurve(n) mit nur einem Griff' + tag + '.');
      // waagerechte Punkte knapp neben einer Metriklinie (1–3 Einheiten daneben) – meist ein Versehen
      const lines = zonesOf(m).concat([+(m.descender != null ? m.descender : project.descender) || 0]);
      let near = 0, ex = null;
      for (const c of L.contours || []) for (const q of c.pts || []) { const y = q.a[1]; if (Math.abs(q.l[1] - y) > 0.01 || Math.abs(q.r[1] - y) > 0.01) continue; for (const z of lines) { const d = Math.abs(y - z); if (d > 0.5 && d <= 3) { near++; if (!ex) ex = [Math.round(y * 10) / 10, z]; break; } } }
      if (near) push('nearMetric', raw.name, near + ' Punkt(e) knapp neben einer Metriklinie, z. B. y = ' + ex[0] + ' statt ' + ex[1] + tag + '.');
    }
  }
  // Pfadrichtung (Info: der Export dreht sie selbst richtig)
  const dirN = new Map(); for (const n in (result && result.dirFlags) || {}) { const k = (result.dirFlags[n] || []).filter(Boolean).length; const base = n.split('#')[0]; if (k && !dirN.has(base)) dirN.set(base, k); }
  for (const [n, k] of dirN) push('direction', n, k + ' Kontur(en) laufen andersherum.');
  out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || a.code.localeCompare(b.code) || a.glyph.localeCompare(b.glyph));
  return out;
}
