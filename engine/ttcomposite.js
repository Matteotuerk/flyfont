// Ductus – Komponenten im TrueType-Export erhalten (wie Glyphs): Glyphen, die nur aus Komponenten bestehen, werden als
// zusammengesetzte Glyphen (composite glyf) geschrieben statt aufgelöst. Aufgelöst wird wie in Glyphs nur, wenn
//  – eine Komponente skaliert/gedreht/geneigt ist (außer Parameter „Keep Transformed Components“),
//  – Komponenten sich überlappen (außer „Keep Overlapping Components“, dann mit OVERLAP_COMPOUND),
//  – eine Komponente nicht exportiert wird, eine Smart-Komponente ist oder ein Export-Filter die Glyphe verändert hat,
//  – der Parameter „Decompose Components“ / „Decompose Components in Variable Font“ es verlangt (optional mit Glyphenliste) oder „Decompose Glyphs“ die Glyphe nennt.
// Die Komponenten-Glyphen behalten ihre eigenen Anweisungen; ROUND_XY_TO_GRID setzt die Versätze aufs Pixelraster.

const ARG_WORDS = 0x1, XY_VALUES = 0x2, ROUND_XY = 0x4, HAVE_SCALE = 0x8, MORE = 0x20, XY_SCALE = 0x40, TWO_BY_TWO = 0x80, HAVE_INSTR = 0x100, USE_MY_METRICS = 0x200, OVERLAP_COMPOUND = 0x400;

const cpOn = (project, n) => { const c = (project.customParams || []).find((x) => x && x.name === n && !x.disabled); if (!c) return null; const v = c.value; if (v === false || v === 0 || v === '0') return null; return v == null || v === true || v === 1 || v === '1' ? true : v; };
const listOf = (v) => (v === true ? null : [].concat(v).flatMap((x) => String(x).split(/[\s,]+/)).filter(Boolean));

// grobe Polylinie einer Kontur (für den Überlappungstest)
function poly(c, M) { const out = []; const P = c.pts; const n = P.length; if (!n) return out; const T = M || ((v) => v);
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; const p0 = a.a, p1 = a.r || a.a, p2 = b.l || b.a, p3 = b.a; const curve = p1[0] !== p0[0] || p1[1] !== p0[1] || p2[0] !== p3[0] || p2[1] !== p3[1];
    const steps = curve ? 8 : 1; for (let k = 0; k < steps; k++) { const t = k / steps, u = 1 - t; out.push(T([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]])); } }
  return out; }
const bbox = (pts) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } return [x0, y0, x1, y1]; };
function segX(a, b, c, d) { const d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); const d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]); return d1 * d2 < 0 && d3 * d4 < 0; }
function inside(p, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function shapesOverlap(A, B) { // A, B: Listen von Ringen
  const ba = bbox(A.flat()), bb = bbox(B.flat()); if (ba[2] <= bb[0] || bb[2] <= ba[0] || ba[3] <= bb[1] || bb[3] <= ba[1]) return false;
  for (const r of A) for (const s of B) { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; for (let j = 0; j < s.length; j++) if (segX(a, b, s[j], s[(j + 1) % s.length])) return true; } }
  for (const r of A) if (r.length && B.some((s) => inside(r[0], s))) return true; for (const s of B) if (s.length && A.some((r) => inside(s[0], r))) return true;
  return false; }

// Komponenten einer Glyphe als TrueType-Versätze: Punkt = M · (Punkt der Komponenten-Glyphe) + (dx, dy)
export function glyphComps(g, metrics, gid) {
  const dxG = (metrics[g.name] || {}).dx || 0; const tr = g.compPos.some((c) => c.sx != null || c.angle || c.slant);
  return g.compPos.map((c) => { const sx = c.sx != null ? +c.sx : 1, sy = c.sy != null ? +c.sy : 1, an = (+c.angle || 0) * Math.PI / 180;
    const m = [Math.cos(an) * sx, Math.sin(an) * sx, -Math.sin(an) * sy, Math.cos(an) * sy]; // x' = m0*x + m2*y, y' = m1*x + m3*y
    const dxR = (metrics[c.ref] || {}).dx || 0;
    return { gid: gid(c.ref), ref: c.ref, dx: Math.round(c.dx + dxG - m[0] * dxR), dy: Math.round(c.dy - m[1] * dxR), m: tr ? m : null }; });
}
// Welche Glyphen bleiben zusammengesetzt? exported: Exportglyphen (mit compPos), metrics: {name: {dx, advance}}, gid: Name → Glyphennummer
export function compositePlan(project, exported, metrics, gid, opts = {}) {
  const dec = cpOn(project, opts.variable ? 'Decompose Components in Variable Font' : 'Decompose Components'); if (dec === true) return [];
  const dg = cpOn(project, 'Decompose Glyphs'); const decList = dec || dg ? [...(dec ? listOf(dec) : []), ...(dg && dg !== true ? listOf(dg) : [])] : null; /* Decompose Glyphs: diese Glyphen immer als Umriss */ const keepT = !!cpOn(project, 'Keep Transformed Components'), keepO = !!cpOn(project, 'Keep Overlapping Components');
  const dbp = (project.customParams || []).find((x) => x && x.name === 'Decompose Brace Layers' && !x.disabled); const decBrace = !!opts.variable && !!opts.braceGlyphs && opts.braceGlyphs.size > 0 && !(dbp && (dbp.value === false || dbp.value === 0 || dbp.value === '0'));
  const byName = new Map(exported.map((g) => [g.name, g])); const out = [];
  for (const g of exported) {
    if (!g.isComposite || !g.compPos || !g.compPos.length || g.filtered || (decList && decList.includes(g.name))) continue;
    if (g.compPos.some((c) => (c.piece && Object.keys(c.piece).length) || gid(c.ref) < 0 || !byName.has(c.ref))) continue;
    if (decBrace && g.compPos.some((c) => opts.braceGlyphs.has(c.ref))) continue; /* Decompose Brace Layers (Handbuch, Standard an): Komponenten auf Glyphen mit Zwischenebenen im VF auflösen */
    const tr = g.compPos.some((c) => c.sx != null || c.angle || c.slant); if (tr && !keepT) continue;
    if (tr && g.compPos.some((c) => c.slant)) continue; // Neigung lässt sich als 2×2 schreiben, Glyphs löst sie aber auf
    const comps = glyphComps(g, metrics, gid); const rings = [];
    g.compPos.forEach((c, i) => { const m = comps[i].m || [1, 0, 0, 1]; const R = byName.get(c.ref); const T = (v) => [m[0] * v[0] + m[2] * v[1] + c.dx, m[1] * v[0] + m[3] * v[1] + c.dy]; rings.push((R.contours || []).map((k) => poly(k, T))); });
    let ov = false; for (let i = 0; i < rings.length && !ov; i++) for (let j = i + 1; j < rings.length && !ov; j++) if (shapesOverlap(rings[i], rings[j])) ov = true;
    if (ov && !keepO) continue;
    const adv = (metrics[g.name] || {}).advance; const um = comps.findIndex((c) => !c.m && c.dx === 0 && (metrics[c.ref] || {}).advance === adv);
    out.push({ name: g.name, gid: gid(g.name), comps, overlap: ov, useMetrics: um });
  }
  return out;
}

// glyf/loca einer TrueType-Datei: Einträge der Plan-Glyphen durch zusammengesetzte Glyphen ersetzen
export function applyComposites(ttf, plan, readTables, writeTables) {
  if (!plan || !plan.length) return ttf;
  const { flavor, tables } = readTables(ttf); if (!tables.glyf || !tables.loca || !tables.head || !tables.maxp) return ttf;
  const hv = new DataView(tables.head.buffer, tables.head.byteOffset, tables.head.byteLength); const long = hv.getInt16(50) === 1;
  const lv = new DataView(tables.loca.buffer, tables.loca.byteOffset, tables.loca.byteLength); const N = (tables.loca.length / (long ? 4 : 2)) - 1;
  const off = (i) => (long ? lv.getUint32(4 * i) : 2 * lv.getUint16(2 * i));
  const ents = []; for (let i = 0; i < N; i++) ents.push(tables.glyf.slice(off(i), off(i + 1)));
  const byGid = new Map(plan.map((p) => [p.gid, p]));
  for (const [gi, p] of byGid) {
    const old = ents[gi]; if (!old || old.length < 10) continue; // ohne Umriss (leer) bleibt leer
    const dv0 = new DataView(old.buffer, old.byteOffset, 10); ents[gi] = compositeBytes(p, [dv0.getInt16(2), dv0.getInt16(4), dv0.getInt16(6), dv0.getInt16(8)]);
  }
  return finishComposites(tables, flavor, ents, byGid, writeTables);
}
// eine zusammengesetzte Glyphe (glyf-Eintrag) aus Plan und Begrenzung
export function compositeBytes(p, bbox) {
  { const parts = []; p.comps.forEach((c, i) => {
      let fl = XY_VALUES | ROUND_XY; const words = Math.abs(c.dx) > 127 || Math.abs(c.dy) > 127; if (words) fl |= ARG_WORDS; if (i < p.comps.length - 1) fl |= MORE;
      if (i === p.useMetrics) fl |= USE_MY_METRICS; if (i === 0 && p.overlap) fl |= OVERLAP_COMPOUND;
      let tf = []; if (c.m) { const [a, b, cc, d] = c.m; if (Math.abs(b) < 1e-6 && Math.abs(cc) < 1e-6) { if (Math.abs(a - d) < 1e-6) { fl |= HAVE_SCALE; tf = [a]; } else { fl |= XY_SCALE; tf = [a, d]; } } else { fl |= TWO_BY_TWO; tf = [a, b, cc, d]; } }
      const len = 4 + (words ? 4 : 2) + 2 * tf.length; const u = new Uint8Array(len); const dv = new DataView(u.buffer);
      dv.setUint16(0, fl); dv.setUint16(2, c.gid); let q = 4; if (words) { dv.setInt16(q, c.dx); dv.setInt16(q + 2, c.dy); q += 4; } else { dv.setInt8(q, c.dx); dv.setInt8(q + 1, c.dy); q += 2; }
      for (const v of tf) { dv.setInt16(q, Math.max(-32768, Math.min(32767, Math.round(v * 16384)))); q += 2; } parts.push(u); });
    const size = 10 + parts.reduce((a, u) => a + u.length, 0); const pad = size % 2; const nd = new Uint8Array(size + pad); const hv = new DataView(nd.buffer); hv.setInt16(0, -1); bbox.forEach((v, k) => hv.setInt16(2 + 2 * k, Math.round(v)));
    let q = 10; for (const u of parts) { nd.set(u, q); q += u.length; } return nd; }
}
// glyf/loca/maxp aus den Einträgen neu schreiben (maxp mit Komponenten-Kennzahlen)
export function finishComposites(tables, flavor, ents, byGid, writeTables) {
  const { mP, mC, mE, mD } = compositeStats(ents, byGid);
  const maxp = tables.maxp.slice(); if (maxp.length >= 32) { const mv = new DataView(maxp.buffer); const up = (o, v) => mv.setUint16(o, Math.max(mv.getUint16(o), v)); up(10, mP); up(12, mC); up(28, mE); up(30, mD); }
  let size = 0; const offs = []; for (const e of ents) { offs.push(size); size += e.length + (e.length % 2); } offs.push(size);
  const glyf = new Uint8Array(size); ents.forEach((e, i) => glyf.set(e, offs[i]));
  const loca = new Uint8Array(4 * offs.length); const ldv = new DataView(loca.buffer); offs.forEach((o, i) => ldv.setUint32(4 * i, o));
  const head = tables.head.slice(); new DataView(head.buffer).setInt16(50, 1);
  return writeTables(flavor, { ...tables, glyf, loca, head, maxp });
}
// maxp-Kennzahlen der zusammengesetzten Glyphen (Punkte/Konturen gesamt, Anzahl Komponenten, Tiefe)
export function compositeStats(ents, byGid) {
  const simple = (gi) => { const d = ents[gi]; if (!d || d.length < 10) return { pts: 0, cts: 0 }; const dv = new DataView(d.buffer, d.byteOffset, d.byteLength); const nc = dv.getInt16(0); if (nc < 0) return null; return { pts: nc ? dv.getUint16(10 + 2 * (nc - 1)) + 1 : 0, cts: nc }; };
  const memo = new Map(); const stat = (gi, depth = 0) => { if (memo.has(gi)) return memo.get(gi); const s = simple(gi); if (s) return { ...s, depth: 0, el: 0 }; if (depth > 8) return { pts: 0, cts: 0, depth: 0, el: 0 }; const p = byGid.get(gi); let r = { pts: 0, cts: 0, depth: 1, el: p ? p.comps.length : 0 };
    if (p) for (const c of p.comps) { const x = stat(c.gid, depth + 1); r.pts += x.pts; r.cts += x.cts; r.depth = Math.max(r.depth, x.depth + 1); } memo.set(gi, r); return r; };
  let mP = 0, mC = 0, mE = 0, mD = 0; for (const gi of byGid.keys()) { const s = stat(gi); mP = Math.max(mP, s.pts); mC = Math.max(mC, s.cts); mE = Math.max(mE, s.el); mD = Math.max(mD, s.depth); }
  return { mP, mC, mE, mD };
}
export { HAVE_INSTR };
