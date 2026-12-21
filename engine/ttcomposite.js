// Ductus – TrueType-Komposit-Glyphen (glyf) wie Glyphs: Glyphen, die nur aus Komponenten bestehen, werden als
// Verweise geschrieben statt als Umriss. Standard: nur unverzerrte Komponenten (nur verschoben) und nur, wenn das
// Ergebnis Punkt für Punkt dem aufgelösten Umriss entspricht (z. B. nicht, wenn Remove Overlap sie verschmolzen hat).
// „Keep Transformed Components“: auch skalierte/gedrehte/schräge Komponenten (2×2-Matrix).
// „Keep Overlapping Components“: auch überlappende Komponenten (der Umriss bleibt dann unverschmolzen).
import { readTables, writeTables } from './fontbuilder.js';

// einfache Glyphe lesen: Konturenden, Punkte [x, y, on]
export function parseSimpleGlyf(d) {
  if (!d || d.length < 10) return null; const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const nc = v.getInt16(0); if (nc < 0) return null; let p = 10; const ends = [];
  for (let i = 0; i < nc; i++) { ends.push(v.getUint16(p)); p += 2; }
  const nIns = v.getUint16(p); p += 2 + nIns; const n = nc ? ends[nc - 1] + 1 : 0; const fl = [];
  while (fl.length < n) { const f = d[p++]; fl.push(f); if (f & 8) { let r = d[p++]; while (r--) fl.push(f); } }
  const xs = [], ys = []; let x = 0, y = 0;
  for (const f of fl) { if (f & 2) { const b = d[p++]; x += f & 16 ? b : -b; } else if (!(f & 16)) { x += v.getInt16(p); p += 2; } xs.push(x); }
  for (const f of fl) { if (f & 4) { const b = d[p++]; y += f & 32 ? b : -b; } else if (!(f & 32)) { y += v.getInt16(p); p += 2; } ys.push(y); }
  return { ends, pts: fl.map((f, i) => [xs[i], ys[i], f & 1 ? 1 : 0]), bbox: [v.getInt16(2), v.getInt16(4), v.getInt16(6), v.getInt16(8)] };
}
const contoursOf = (g) => { const out = []; let s = 0; for (const e of g.ends) { out.push(g.pts.slice(s, e + 1)); s = e + 1; } return out; };
// Kontur als Ring: gleich bis auf Startpunkt
const ringKey = (c) => c.map((q) => q.join(',')).join(';');
function sameRing(a, b) { if (a.length !== b.length) return false; const kb = b.map((q) => q.join(',')); const ka = a.map((q) => q.join(',')); const i0 = kb.indexOf(ka[0]); if (i0 < 0) return false; for (let k = 0; k < ka.length; k++) if (ka[k] !== kb[(i0 + k) % kb.length]) return false; return true; }
// Konturen-Mengen gleich (Reihenfolge und Startpunkte egal; Rendering identisch)
export function sameOutline(A, B, tol = 0) {
  if (A.length !== B.length) return false; const used = new Array(B.length).fill(false);
  for (const a of A) { let hit = -1;
    for (let j = 0; j < B.length && hit < 0; j++) { if (used[j] || B[j].length !== a.length) continue;
      if (!tol) { if (sameRing(a, B[j])) hit = j; continue; }
      const b = B[j]; for (let s = 0; s < b.length && hit < 0; s++) { let ok = true; for (let k = 0; k < a.length && ok; k++) { const q = b[(s + k) % b.length]; ok = q[2] === a[k][2] && Math.abs(q[0] - a[k][0]) <= tol && Math.abs(q[1] - a[k][1]) <= tol; } if (ok) hit = j; } }
    if (hit < 0) return false; used[hit] = true; }
  return true;
}
// Matrix einer Komponente (wie fontbuilder: scale → rotate → slant, dann verschieben)
export function compMatrix2(c) {
  const sx = c.sx != null ? +c.sx : 1, sy = c.sy != null ? +c.sy : 1, an = (+c.angle || 0) * Math.PI / 180;
  const kx = c.slant ? Math.tan((+c.slant[0] || 0) * Math.PI / 180) : 0, ky = c.slant ? Math.tan((+c.slant[1] || 0) * Math.PI / 180) : 0;
  const a0 = Math.cos(an) * sx, c0 = -Math.sin(an) * sy, b0 = Math.sin(an) * sx, d0 = Math.cos(an) * sy;
  return [a0 + kx * b0, ky * a0 + b0, c0 + kx * d0, ky * c0 + d0]; // x' = m0·x + m2·y, y' = m1·x + m3·y
}
const isIdent = (m) => Math.abs(m[0] - 1) < 1e-9 && Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9 && Math.abs(m[3] - 1) < 1e-9;
const f2 = (v) => Math.round(v * 16384);

// Komposit-Eintrag schreiben; comps: [{gid, dx, dy, m}]
export function compositeEntry(comps, bbox, useMyMetrics = -1) {
  const parts = []; let len = 10;
  comps.forEach((c, i) => {
    const words = c.dx < -128 || c.dx > 127 || c.dy < -128 || c.dy > 127; const m = c.m && !isIdent(c.m) ? c.m : null;
    const sc = !m ? 0 : Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9 ? (Math.abs(m[0] - m[3]) < 1e-9 ? 1 : 2) : 4;
    let fl = 0x0002 | 0x0004 | (words ? 0x0001 : 0) | (i < comps.length - 1 ? 0x0020 : 0) | (i === useMyMetrics ? 0x0200 : 0) | (sc === 1 ? 0x0008 : sc === 2 ? 0x0040 : sc === 4 ? 0x0080 : 0);
    const b = [fl >> 8, fl & 255, c.gid >> 8, c.gid & 255];
    const i16 = (v) => { v = Math.round(v) & 0xffff; b.push(v >> 8, v & 255); };
    if (words) { i16(c.dx); i16(c.dy); } else { b.push(c.dx & 255, c.dy & 255); }
    if (sc === 1) i16(f2(m[0])); else if (sc === 2) { i16(f2(m[0])); i16(f2(m[3])); } else if (sc === 4) { i16(f2(m[0])); i16(f2(m[1])); i16(f2(m[2])); i16(f2(m[3])); }
    parts.push(b); len += b.length;
  });
  const out = new Uint8Array((len + 3) & ~3); const v = new DataView(out.buffer); v.setInt16(0, -1); bbox.forEach((x, i) => v.setInt16(2 + 2 * i, x));
  let p = 10; for (const b of parts) { out.set(b, p); p += b.length; } return out;
}
const cpOn = (project, n) => { const x = (project.customParams || []).find((c) => c && c.name === n && !c.disabled); return !!x && x.value !== false && x.value !== 0 && x.value !== '0' && x.value !== ''; };
const cpList = (project, n) => [].concat(...(project.customParams || []).filter((c) => c && c.name === n && !c.disabled).map((c) => [].concat(c.value).flatMap((v) => String(v).split(/[\s,]+/)))).filter(Boolean);

// Plan: welche Glyphen kommen als Komposit in Frage (Name → Komponenten mit Name, Versatz, Matrix)
export function compositePlan(project, glyphs, opts = {}) {
  const keepT = cpOn(project, 'Keep Transformed Components'), keepO = cpOn(project, 'Keep Overlapping Components');
  const dec = new Set(cpList(project, 'Decompose Glyphs')); const skip = opts.skip || new Set();
  const plan = new Map();
  for (const g of glyphs || []) {
    if (!g.compPos || !g.compPos.length || !g.isComposite || dec.has(g.name) || skip.has(g.name)) continue;
    if (g.compPos.some((c) => c.piece && Object.keys(c.piece).length) || g.compPos.some((c) => c.side)) continue; /* Smart-Komponenten: eigener Umriss */
    const comps = g.compPos.map((c) => ({ ref: c.ref, dx: +c.dx || 0, dy: +c.dy || 0, m: compMatrix2(c) }));
    if (!keepT && comps.some((c) => !isIdent(c.m))) continue;
    if (comps.some((c) => c.m.some((x) => Math.abs(x) >= 2))) continue; /* F2Dot14 */
    plan.set(g.name, { comps, keepO });
  }
  return plan;
}

// statische TTF: Kandidaten prüfen und als Komposit schreiben; names[gid] = Glyphenname
export function compositeTTF(ttf, names, plan) {
  if (!plan || !plan.size) return { ttf, n: 0 };
  const { flavor, tables } = readTables(ttf); if (!tables.glyf || !tables.loca || !tables.head || !tables.maxp) return { ttf, n: 0 };
  const hv = new DataView(tables.head.buffer, tables.head.byteOffset, tables.head.byteLength); const long = hv.getInt16(50) === 1;
  const lv = new DataView(tables.loca.buffer, tables.loca.byteOffset, tables.loca.byteLength); const N = names.length;
  const off = (i) => (long ? lv.getUint32(4 * i) : 2 * lv.getUint16(2 * i));
  const raw = []; for (let i = 0; i < N; i++) raw.push(tables.glyf.slice(off(i), off(i + 1)));
  const gidOf = new Map(names.map((n, i) => [n, i])); const parsed = raw.map((d) => (d.length ? parseSimpleGlyf(d) : null));
  const out = raw.slice(); let n = 0, maxEl = 0;
  for (const [name, p] of plan) {
    const gi = gidOf.get(name); if (gi == null || !parsed[gi]) continue;
    const cs = []; let ok = true; const expect = [];
    for (const c of p.comps) {
      const cg = gidOf.get(c.ref); if (cg == null || cg === gi) { ok = false; break; }
      const sub = parsed[cg]; if (!sub) { if (raw[cg].length) { ok = false; break; } }
      const dx = Math.round(c.dx), dy = Math.round(c.dy); const ident = isIdent(c.m); if (ident && (Math.abs(dx - c.dx) > 0.01 || Math.abs(dy - c.dy) > 0.01)) { ok = false; break; }
      if (sub) for (const k of contoursOf(sub)) expect.push(k.map((q) => (ident ? [q[0] + dx, q[1] + dy, q[2]] : [c.m[0] * q[0] + c.m[2] * q[1] + dx, c.m[1] * q[0] + c.m[3] * q[1] + dy, q[2]])));
      cs.push({ gid: cg, dx, dy, m: ident ? null : c.m });
    }
    if (!ok || !cs.length) continue;
    const have = contoursOf(parsed[gi]); const transformed = cs.some((c) => c.m);
    if (!sameOutline(expect, have, transformed ? 1.01 : 0)) {
      // Keep Overlapping Components: Umriss wurde nur durch Remove Overlap verändert → trotzdem Komposit
      if (!p.keepO) continue;
    }
    const ex = expect.flat(); if (!ex.length) continue;
    const bb = [Math.min(...ex.map((q) => q[0])), Math.min(...ex.map((q) => q[1])), Math.max(...ex.map((q) => q[0])), Math.max(...ex.map((q) => q[1]))].map(Math.round);
    out[gi] = compositeEntry(cs, bb); n++; maxEl = Math.max(maxEl, cs.length);
  }
  if (!n) return { ttf, n: 0 };
  return { ttf: rebuild(flavor, tables, out, maxEl), n };
}
function depthOf(out) {
  const kids = (d) => { if (!d.length || new DataView(d.buffer, d.byteOffset).getInt16(0) >= 0) return []; const v = new DataView(d.buffer, d.byteOffset, d.byteLength); const r = []; let p = 10; for (;;) { const fl = v.getUint16(p); r.push(v.getUint16(p + 2)); p += 4 + (fl & 1 ? 4 : 2) + (fl & 8 ? 2 : fl & 0x40 ? 4 : fl & 0x80 ? 8 : 0); if (!(fl & 0x20)) break; } return r; };
  const memo = new Map(); const dep = (i, s = 0) => { if (memo.has(i)) return memo.get(i); if (s > 16) return 0; const k = kids(out[i]); const r = k.length ? 1 + Math.max(...k.map((j) => dep(j, s + 1))) : 0; memo.set(i, r); return r; };
  const pts = new Map(); const ptsOf = (i, s = 0) => { if (pts.has(i)) return pts.get(i); const k = kids(out[i]); let r; if (!k.length) { const g = out[i].length ? parseSimpleGlyf(out[i]) : null; r = g ? [g.pts.length, g.ends.length] : [0, 0]; } else { r = [0, 0]; if (s < 16) for (const j of k) { const q = ptsOf(j, s + 1); r[0] += q[0]; r[1] += q[1]; } } pts.set(i, r); return r; };
  let D = 0, P = 0, C = 0; out.forEach((d, i) => { if (kids(d).length) { D = Math.max(D, dep(i)); const q = ptsOf(i); P = Math.max(P, q[0]); C = Math.max(C, q[1]); } });
  return { D, P, C };
}
function rebuild(flavor, tables, out, maxEl) {
  let size = 0; const offs = []; for (const e of out) { offs.push(size); size += e.length + (e.length & 1); } offs.push(size);
  const glyf = new Uint8Array(size); out.forEach((e, i) => glyf.set(e, offs[i]));
  const loca = new Uint8Array(4 * offs.length); const lv = new DataView(loca.buffer); offs.forEach((o, i) => lv.setUint32(4 * i, o));
  const head = tables.head.slice(); new DataView(head.buffer).setInt16(50, 1);
  const maxp = tables.maxp.slice(); const mv = new DataView(maxp.buffer);
  if (maxp.length >= 32) { const { D, P, C } = depthOf(out); mv.setUint16(10, P); mv.setUint16(12, C); mv.setUint16(28, Math.max(mv.getUint16(28), maxEl)); mv.setUint16(30, Math.max(mv.getUint16(30), D)); }
  return writeTables(flavor, { ...tables, glyf, loca, head, maxp });
}
