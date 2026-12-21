// Ductus – eigene TrueType-Anweisungen (wie der TT-Instructor in Glyphs, Grundfunktionen): „Align“ (Punkt aufs
// Pixelraster runden) und „Stem“ (Abstand zweier Punkte als gerundete Stammbreite aus der cvt-Tabelle), je Achse.
// Gespeichert als Glyphs-Hints TTAnchor/TTStem, beim TTF-Export in Bytecode übersetzt (wenn ttfautohint aus ist).
import { app, activeLayer, activeGlyphName, editLayer, cmd, toast } from './app.js';
import { selNodes } from './main.js';
import { readTables, writeTables } from '../engine/fontbuilder.js';
import * as opentype from 'opentype.js';

// ---- Bearbeiten ----
function addTT(kind) {
  const sn = selNodes(); const L = activeLayer(); if (!L) return;
  if (kind === 'stem' && sn.length !== 2) return toast('Select exactly two points for a TrueType stem.', 'warn', 3000);
  if (kind === 'anchor' && !sn.length) return toast('Select one or more points to align to the pixel grid.', 'warn', 3000);
  const P = (k) => L.paths[k[0]].pts[k[1]].a;
  editLayer(kind === 'stem' ? 'Add TrueType Stem' : 'Add TrueType Align', (L2) => {
    L2.hints = L2.hints || [];
    if (kind === 'stem') { const a = P(sn[0]), b = P(sn[1]); L2.hints.push({ tt: 'stem', h: Math.abs(b[1] - a[1]) >= Math.abs(b[0] - a[0]), o: sn[0].slice(0, 2), t: sn[1].slice(0, 2) }); }
    else for (const k of sn) if (!L2.hints.some((h) => h.tt === 'anchor' && h.o[0] === k[0] && h.o[1] === k[1])) L2.hints.push({ tt: 'anchor', h: true, o: k.slice(0, 2) });
  });
}
function removeTT() { editLayer('Remove TrueType Hints', (L) => { L.hints = (L.hints || []).filter((h) => !h.tt); }); }
const hasTT = (L) => !!(L && (L.hints || []).some((h) => h.tt));

// ---- Anzeige (in der TrueType-Pixelansicht) ----
export function drawTTHints(ctx, L, T) {
  const hs = (L.hints || []).filter((h) => h.tt); if (!hs.length) return; const pt = (k) => L.paths[k[0]] && L.paths[k[0]].pts[k[1]] && L.paths[k[0]].pts[k[1]].a;
  ctx.save(); ctx.strokeStyle = '#8a3fd1'; ctx.fillStyle = '#8a3fd1'; ctx.lineWidth = 1.5; ctx.font = '10px system-ui, sans-serif';
  for (const h of hs) { const a = pt(h.o); if (!a) continue; const A = T(a);
    if (h.tt === 'anchor') { ctx.beginPath(); ctx.moveTo(A[0], A[1] - (h.h ? 10 : 0)); ctx.lineTo(A[0], A[1] + (h.h ? 10 : 0)); ctx.moveTo(A[0] - (h.h ? 0 : 10), A[1]); ctx.lineTo(A[0] + (h.h ? 0 : 10), A[1]); ctx.stroke(); ctx.beginPath(); ctx.arc(A[0], A[1], 4, 0, 7); ctx.stroke(); continue; }
    const b = pt(h.t); if (!b) continue; const B = T(b); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.beginPath(); ctx.arc(B[0], B[1], 3, 0, 7); ctx.fill();
    ctx.fillText('S ' + Math.round(Math.abs(h.h ? b[1] - a[1] : b[0] - a[0])), (A[0] + B[0]) / 2 + 4, (A[1] + B[1]) / 2); }
  ctx.restore();
}

// ---- Export: Bytecode in glyf schreiben ----
function parseSimple(d) { // d: Uint8Array einer einfachen Glyphe → Punkte + Lage der Anweisungen
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength); const nc = dv.getInt16(0); if (nc <= 0) return null;
  const ends = []; for (let i = 0; i < nc; i++) ends.push(dv.getUint16(10 + 2 * i)); const n = ends[nc - 1] + 1; const il = dv.getUint16(10 + 2 * nc); let p = 12 + 2 * nc + il; const instrEnd = p;
  const flags = []; while (flags.length < n) { const f = d[p++]; flags.push(f); if (f & 8) { let r = d[p++]; while (r--) flags.push(f); } }
  const xs = [], ys = []; let v = 0; for (const f of flags) { if (f & 2) { const b = d[p++]; v += f & 16 ? b : -b; } else if (!(f & 16)) { v += dv.getInt16(p); p += 2; } xs.push(v); }
  v = 0; for (const f of flags) { if (f & 4) { const b = d[p++]; v += f & 32 ? b : -b; } else if (!(f & 32)) { v += dv.getInt16(p); p += 2; } ys.push(v); }
  return { nc, ends, il, instrStart: 12 + 2 * nc, instrEnd, pts: xs.map((x, i) => [x, ys[i], !!(flags[i] & 1)]) };
}
const push = (vals) => { const out = []; for (let i = 0; i < vals.length; i += 8) { const ch = vals.slice(i, i + 8); if (ch.every((v) => v < 256)) out.push(0xb0 + ch.length - 1, ...ch); else { out.push(0xb8 + ch.length - 1); for (const v of ch) out.push((v >> 8) & 255, v & 255); } } return out; };
export function compileGlyph(hints, idxOf, cvtIdx) {
  const code = []; let maxStack = 0;
  for (const axis of [true, false]) { const hs = hints.filter((h) => !!h.h === axis); if (!hs.length) continue; code.push(axis ? 0x00 : 0x01); // SVTCA y / x
    for (const h of hs) { const o = idxOf(h.o); if (o == null) continue;
      if (h.tt === 'anchor') { code.push(...push([o]), 0x2f); maxStack = Math.max(maxStack, 1); continue; } // MDAP[rnd]
      const t = idxOf(h.t); if (t == null) continue; const c = cvtIdx(h); code.push(...push([o]), 0x2f, ...push([t, c]), 0xed); maxStack = Math.max(maxStack, 2); } // MIRP[min,rnd,black]
    code.push(axis ? 0x30 : 0x31); } // IUP
  return { code, maxStack };
}
export function instructTTF(bytes, master) {
  const { flavor, tables } = readTables(bytes); if (!tables.glyf || !tables.loca) return { bytes, n: 0 };
  const f = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); const N = f.numGlyphs; const upm = f.unitsPerEm;
  const hv = new DataView(tables.head.buffer, tables.head.byteOffset, tables.head.byteLength); const long = hv.getInt16(50) === 1; const lv = new DataView(tables.loca.buffer, tables.loca.byteOffset, tables.loca.byteLength);
  const off = (i) => (long ? lv.getUint32(4 * i) : 2 * lv.getUint16(2 * i));
  const cvt = []; const cvtIdx = (h) => { const v = h._d; let k = cvt.indexOf(v); if (k < 0) { k = cvt.length; cvt.push(v); } return k; };
  const glyphs = []; let n = 0, maxStack = 0, maxIns = 0; const warn = [];
  for (let gi = 0; gi < N; gi++) {
    let d = tables.glyf.slice(off(gi), off(gi + 1)); const name = f.glyphs.get(gi).name; const L = name && app.font.glyph(name) ? app.font.layer(name, master) : null;
    const hs = L ? (L.hints || []).filter((h) => h.tt) : [];
    if (hs.length && d.length) { const g = parseSimple(d);
      if (g) { const on = g.pts.map((p, i) => [p, i]).filter(([p]) => p[2]); const nodes = (k) => L.paths[k[0]] && L.paths[k[0]].pts[k[1]] && L.paths[k[0]].pts[k[1]].a;
        // Versatz zwischen Zeichnung und Datei (z. B. Seitenabstand-Ausgleich) über die linkeste Kante schätzen
        let mx = Infinity; for (const P of L.paths) for (const q of P.pts) mx = Math.min(mx, q.a[0]); const tx = Math.min(...g.pts.map((p) => p[0])); const dx = isFinite(mx) ? tx - mx : 0; const tol = upm * 0.004 + 0.6;
        const idxOf = (k) => { const a = nodes(k); if (!a) return null; let best = null, bd = Infinity; for (const [p, i] of on) { const dd = Math.hypot(p[0] - a[0] - dx, p[1] - a[1]); if (dd < bd) { bd = dd; best = i; } } return bd <= tol ? best : null; };
        for (const h of hs) if (h.tt === 'stem') { const a = nodes(h.o), b = nodes(h.t); h._d = a && b ? Math.round(Math.abs(h.h ? b[1] - a[1] : b[0] - a[0])) : 0; }
        const missing = hs.filter((h) => idxOf(h.o) == null || (h.t && idxOf(h.t) == null)).length; if (missing) warn.push(name + ': ' + missing + ' TrueType hint(s) without a matching point');
        const c = compileGlyph(hs, idxOf, cvtIdx); for (const h of hs) delete h._d;
        if (c.code.length) { const head = d.slice(0, g.instrStart - 2); const rest = d.slice(g.instrEnd); const nd = new Uint8Array(head.length + 2 + c.code.length + rest.length);
          nd.set(head, 0); new DataView(nd.buffer).setUint16(head.length, c.code.length); nd.set(c.code, head.length + 2); nd.set(rest, head.length + 2 + c.code.length); d = nd; n++; maxStack = Math.max(maxStack, c.maxStack); maxIns = Math.max(maxIns, c.code.length); } } }
    glyphs.push(d);
  }
  if (!n) return { bytes, n: 0, warnings: warn };
  // glyf + loca (lang) neu, cvt, maxp, gasp
  let size = 0; const offs = []; for (const d of glyphs) { offs.push(size); size += d.length + ((4 - (d.length % 4)) % 4); } offs.push(size);
  const glyf = new Uint8Array(size); glyphs.forEach((d, i) => glyf.set(d, offs[i])); const loca = new Uint8Array(4 * (N + 1)); const ldv = new DataView(loca.buffer); offs.forEach((o, i) => ldv.setUint32(4 * i, o));
  tables.glyf = glyf; tables.loca = loca; tables.head = tables.head.slice(); new DataView(tables.head.buffer).setInt16(50, 1);
  const cv = new Uint8Array(2 * cvt.length); const cdv = new DataView(cv.buffer); cvt.forEach((v, i) => cdv.setInt16(2 * i, v)); tables['cvt '] = cv;
  if (tables.maxp && tables.maxp.length >= 32) { tables.maxp = tables.maxp.slice(); const m = new DataView(tables.maxp.buffer); if (m.getUint16(14) < 1) m.setUint16(14, 1); /* maxZones */ m.setUint16(24, Math.max(m.getUint16(24), maxStack + 4)); m.setUint16(26, Math.max(m.getUint16(26), maxIns)); }
  if (!tables.gasp) { const g = new Uint8Array(8); const gv = new DataView(g.buffer); gv.setUint16(0, 1); gv.setUint16(2, 1); gv.setUint16(4, 0xffff); gv.setUint16(6, 0x000f); tables.gasp = g; }
  return { bytes: writeTables(flavor, tables), n, warnings: warn };
}

export function registerTTInstruct() {
  const E = () => !!activeGlyphName();
  cmd('addTTStem', 'Path', 'Add TrueType Stem', '', () => addTT('stem'), { enabled: E, syn: 'truetype instructor stem hint ttstem manual hinting' });
  cmd('addTTAnchor', 'Path', 'Add TrueType Align', '', () => addTT('anchor'), { enabled: E, syn: 'truetype instructor align anchor round grid ttanchor manual hinting' });
  cmd('removeTTHints', 'Path', 'Remove TrueType Hints', '', removeTT, { enabled: () => hasTT(activeLayer()), hideDisabled: true });
}
