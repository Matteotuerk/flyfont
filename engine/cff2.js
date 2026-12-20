// CFF2-Tabelle (variable PostScript-Umrisse, wie „Export variable Font als CFF2“ in Glyphs 4).
// Umrisse je Glyph: Standard-Koordinaten + Deltas je Region (blend-Operator), Regionen im VariationStore.

class B {
  constructor() { this.a = []; }
  u8(v) { this.a.push(v & 255); }
  u16(v) { this.a.push((v >> 8) & 255, v & 255); }
  u32(v) { this.a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  f2dot14(v) { const x = Math.round(v * 16384); this.u16(x < 0 ? x + 65536 : x); }
  raw(b) { for (let i = 0; i < b.length; i++) this.a.push(b[i]); }
  get length() { return this.a.length; }
  bytes() { return Uint8Array.from(this.a); }
}
// Zahl in einem Type-2-Charstring
function csNum(w, v) {
  if (!Number.isInteger(v)) { const f = Math.round(v * 65536); w.u8(255); w.u32(f >>> 0); return; }
  if (v >= -107 && v <= 107) w.u8(v + 139);
  else if (v >= 108 && v <= 1131) { v -= 108; w.u8((v >> 8) + 247); w.u8(v & 255); }
  else if (v >= -1131 && v <= -108) { v = -v - 108; w.u8((v >> 8) + 251); w.u8(v & 255); }
  else if (v >= -32768 && v <= 32767) { w.u8(28); w.u16(v < 0 ? v + 65536 : v); }
  else { const f = v * 65536; w.u8(255); w.u32(f >>> 0); }
}
// Zahl in einem DICT; fest 5 Bytes, wenn fixed (für Offsets, damit die Länge vorher feststeht)
function dictNum(w, v, fixed) {
  if (fixed) { w.u8(29); w.u32(v >>> 0); return; }
  if (v >= -107 && v <= 107) w.u8(v + 139);
  else if (v >= 108 && v <= 1131) { v -= 108; w.u8((v >> 8) + 247); w.u8(v & 255); }
  else if (v >= -1131 && v <= -108) { v = -v - 108; w.u8((v >> 8) + 251); w.u8(v & 255); }
  else if (v >= -32768 && v <= 32767) { w.u8(28); w.u16(v < 0 ? v + 65536 : v); }
  else { w.u8(29); w.u32(v >>> 0); }
}
function dictReal(w, v) {
  // BCD-Zahl (z. B. FontMatrix 0.0005)
  const s = String(+v.toPrecision(10)).replace('e-', 'm').replace('e+', 'e'); const nib = [];
  for (const ch of s) nib.push(ch === '.' ? 0xa : ch === 'e' ? 0xb : ch === 'm' ? 0xc : ch === '-' ? 0xe : +ch);
  nib.push(0xf); if (nib.length % 2) nib.push(0xf);
  w.u8(30); for (let i = 0; i < nib.length; i += 2) w.u8((nib[i] << 4) | nib[i + 1]);
}
function index2(items) { // CFF2-INDEX (Anzahl 32 Bit)
  const w = new B(); w.u32(items.length); if (!items.length) return w.bytes();
  const total = items.reduce((s, x) => s + x.length, 0) + 1; const os = total < 256 ? 1 : total < 65536 ? 2 : total < 16777216 ? 3 : 4;
  w.u8(os); let o = 1; const put = (v) => { for (let k = os - 1; k >= 0; k--) w.u8((v >>> (8 * k)) & 255); };
  put(o); for (const it of items) { o += it.length; put(o); } for (const it of items) w.raw(it);
  return w.bytes();
}

// glyphs: [{ contours: [{start:[x,y], segs:[{t:'L'|'C', p:[[x,y],…]}]}] je Quelle (0 = Standard) , model: {deltas(vals[]), supports} , regionKey }
// Eingabe pro Glyph: { masters: [contoursSrc0, contoursSrc1, …], model } – model.deltas(vector[]) -> [default, d1, …] je Region (supports[1..])
export function buildCFF2({ glyphs, nA, upm }) {
  const regions = [], regKey = new Map();
  const regIdx = (sup) => { const r = []; for (let a = 0; a < nA; a++) r.push(sup[a] ? sup[a] : [0, 0, 0]); const k = JSON.stringify(r); if (!regKey.has(k)) { regKey.set(k, regions.length); regions.push(r); } return regKey.get(k); };
  const vsData = [], vsKey = new Map();
  const charstrings = [];
  let maxStack = 0;
  for (const g of glyphs) {
    const w = new B();
    const srcs = g.masters; const def = srcs[0];
    if (!def.length) { charstrings.push(w.bytes()); continue; }
    // Operanden-Folge pro Quelle (relative Koordinaten), gleiche Struktur in allen Quellen
    const opsOf = (cs) => { const out = []; let cur = [0, 0]; for (const c of cs) { out.push({ op: 21, v: [c.start[0] - cur[0], c.start[1] - cur[1]] }); cur = c.start; for (const s of c.segs) { if (s.t === 'L') { const p = s.p[0]; out.push({ op: 5, v: [p[0] - cur[0], p[1] - cur[1]] }); cur = p; } else { const [p1, p2, p3] = s.p; out.push({ op: 8, v: [p1[0] - cur[0], p1[1] - cur[1], p2[0] - p1[0], p2[1] - p1[1], p3[0] - p2[0], p3[1] - p2[1]] }); cur = p3; } } } return out; };
    const per = srcs.map(opsOf);
    // Absolute Koordinaten je Quelle: Deltas absolut runden, erst danach relativ machen (sonst summieren sich Rundungsfehler entlang der Kontur)
    const absOf = (ops) => { const out = []; let cur = [0, 0]; for (const o of ops) { for (let j = 0; j < o.v.length; j += 2) { cur = [cur[0] + o.v[j], cur[1] + o.v[j + 1]]; out.push(cur[0], cur[1]); } } return out; };
    const toRel = (abs) => { const out = []; let px = 0, py = 0; for (let j = 0; j < abs.length; j += 2) { out.push(abs[j] - px, abs[j + 1] - py); px = abs[j]; py = abs[j + 1]; } return out; };
    const flat = per.map(absOf);
    let deltas = null, regsOfGlyph = [];
    if (g.model && srcs.length > 1) {
      const ds = g.model.deltas(flat, (a, b, f) => a.map((x, i) => x + b[i] * f));
      deltas = ds.slice(1).map((d) => toRel(d.map((x) => Math.round(x))));
      const keep = deltas.map((d) => d.some((x) => x !== 0));
      regsOfGlyph = g.model.supports.slice(1).map((s, i) => (keep[i] ? regIdx(s) : -1));
      deltas = deltas.filter((_, i) => keep[i]); regsOfGlyph = regsOfGlyph.filter((r) => r >= 0);
    }
    const base = toRel(flat[0].map((x) => Math.round(x)));
    if (deltas && deltas.length) {
      const k = regsOfGlyph.join(',');
      if (!vsKey.has(k)) { vsKey.set(k, vsData.length); vsData.push(regsOfGlyph.slice()); }
      const vsi = vsKey.get(k);
      if (vsi !== 0) { csNum(w, vsi); w.u8(15); } // vsindex (CFF2: Operator 15)
    }
    let pos = 0;
    for (const o of per[0]) {
      const n = o.v.length, vals = base.slice(pos, pos + n);
      const ds = deltas && deltas.length ? vals.map((_, j) => deltas.map((d) => d[pos + j])) : null;
      if (ds && ds.some((r) => r.some((x) => x !== 0))) {
        vals.forEach((v) => csNum(w, v)); ds.forEach((r) => r.forEach((x) => csNum(w, x))); csNum(w, n); w.u8(16); // blend
        maxStack = Math.max(maxStack, n + n * deltas.length + 1);
      } else vals.forEach((v) => csNum(w, v));
      w.u8(o.op); pos += n;
    }
    charstrings.push(w.bytes());
  }
  if (!vsData.length) vsData.push([]);
  // VariationStore
  const rl = new B(); rl.u16(nA); rl.u16(regions.length); for (const r of regions) for (let a = 0; a < nA; a++) { rl.f2dot14(r[a][0]); rl.f2dot14(r[a][1]); rl.f2dot14(r[a][2]); }
  const vds = vsData.map((regs) => { const x = new B(); x.u16(0); x.u16(0); x.u16(regs.length); regs.forEach((r) => x.u16(r)); return x.bytes(); });
  const ivs = new B(); const head = 2 + 4 + 2 + 4 * vds.length; ivs.u16(1); ivs.u32(head); ivs.u16(vds.length);
  const rlb = rl.bytes(); let o = head + rlb.length; for (const v of vds) { ivs.u32(o); o += v.length; } ivs.raw(rlb); vds.forEach((v) => ivs.raw(v));
  const ivsB = ivs.bytes(); const vstore = new B(); vstore.u16(ivsB.length); vstore.raw(ivsB);
  // Bausteine
  const csIndex = index2(charstrings), gsubrs = index2([]);
  const priv = new B(); // leeres Private-DICT ist erlaubt; vsindex 0
  const privB = priv.bytes();
  const fm = upm && upm !== 1000;
  const topLen = (fm ? 0 : 0) + 6 + 6 + 7 + (fm ? 0 : 0); // CharStrings(5+1), vstore(5+1), FDArray(5+2)
  let fmBytes = new Uint8Array(0);
  if (fm) { const f = new B(); const s = 1 / upm; dictReal(f, s); dictNum(f, 0); dictNum(f, 0); dictReal(f, s); dictNum(f, 0); dictNum(f, 0); f.u8(12); f.u8(7); fmBytes = f.bytes(); }
  const hdr = 5, topSize = topLen + fmBytes.length;
  const offG = hdr + topSize, offVS = offG + gsubrs.length, offCS = offVS + vstore.length;
  // FDArray mit einem Font-DICT: Private (Größe, Offset)
  const offFD = offCS + csIndex.length;
  const fdDict = (privOff) => { const d = new B(); dictNum(d, privB.length, true); dictNum(d, privOff, true); d.u8(18); return d.bytes(); };
  const fdLen = index2([fdDict(0)]).length; const offPriv = offFD + fdLen;
  const fdArr = index2([fdDict(offPriv)]);
  const top = new B(); top.raw(fmBytes);
  dictNum(top, offCS, true); top.u8(17);
  dictNum(top, offVS, true); top.u8(24);
  dictNum(top, offFD, true); top.u8(12); top.u8(36);
  const out = new B(); out.u8(2); out.u8(0); out.u8(5); out.u16(top.length);
  out.raw(top.bytes()); out.raw(gsubrs); out.raw(vstore.bytes()); out.raw(csIndex); out.raw(fdArr); out.raw(privB);
  return { bytes: out.bytes(), regions: regions.length, vsData: vsData.length, maxStack };
}
