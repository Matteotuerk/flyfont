// Ductus – CID-keyed CFF (Custom Parameter „ROS“, z. B. „Adobe-Identity-0“ oder „Adobe-Japan1-7“):
// die fertige namensbasierte CFF-Tabelle wird in eine CID-Schrift umgeschrieben (ROS, CIDCount, FDArray, FDSelect,
// Zeichensatz Glyphe → CID). CID kommt aus dem Glyphennamen „cidNNNNN“ (wie bei CJK-Schriften üblich), sonst = Glyphen-Nummer.

export function parseROS(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'object' && !Array.isArray(v)) { const r = v.registry ?? v.Registry, o = v.ordering ?? v.Ordering, s = v.supplement ?? v.Supplement; return r && o ? { registry: String(r), ordering: String(o), supplement: +s || 0 } : null; }
  const parts = (Array.isArray(v) ? v.map(String) : String(v).trim().split(/\s*[-,;\s]\s*/)).filter(Boolean);
  if (parts.length < 2) return null; const sup = parts.length > 2 && /^\d+$/.test(parts[parts.length - 1]) ? +parts.pop() : 0;
  return { registry: parts[0], ordering: parts.slice(1).join('-'), supplement: sup };
}

function readIndex(u, pos) {
  const count = (u[pos] << 8) | u[pos + 1]; if (!count) return { end: pos + 2, items: [] };
  const os = u[pos + 2]; const offs = [];
  for (let i = 0; i <= count; i++) { let v = 0; for (let k = 0; k < os; k++) v = v * 256 + u[pos + 3 + i * os + k]; offs.push(v); }
  const base = pos + 3 + (count + 1) * os - 1;
  return { end: base + offs[count], items: offs.slice(0, -1).map((o, i) => u.slice(base + o, base + offs[i + 1])) };
}
function writeIndex(items) {
  if (!items.length) return new Uint8Array([0, 0]);
  const total = items.reduce((s, x) => s + x.length, 0) + 1; const os = total < 0x100 ? 1 : total < 0x10000 ? 2 : total < 0x1000000 ? 3 : 4;
  const out = new Uint8Array(3 + (items.length + 1) * os + total - 1); out[0] = items.length >> 8; out[1] = items.length & 255; out[2] = os;
  let off = 1, p = 3; const put = (v) => { for (let k = os - 1; k >= 0; k--) out[p + k] = (v >>> (8 * (os - 1 - k))) & 255; p += os; };
  put(off); for (const it of items) { off += it.length; put(off); }
  let d = 3 + (items.length + 1) * os; for (const it of items) { out.set(it, d); d += it.length; } return out;
}
/* DICT lesen: Liste [op, operand-bytes, numbers] */
function readDict(b) {
  const out = []; let i = 0, start = 0; const nums = [];
  while (i < b.length) {
    const x = b[i];
    if (x <= 21) { const op = x === 12 ? 1200 + b[i + 1] : x; i += x === 12 ? 2 : 1; out.push({ op, raw: b.slice(start, i), nums: nums.slice() }); nums.length = 0; start = i; continue; }
    if (x === 28) { nums.push((((b[i + 1] << 8) | b[i + 2]) << 16) >> 16); i += 3; }
    else if (x === 29) { nums.push((b[i + 1] << 24) | (b[i + 2] << 16) | (b[i + 3] << 8) | b[i + 4]); i += 5; }
    else if (x === 30) { i++; while (i < b.length) { const n = b[i++]; if ((n & 15) === 15 || (n >> 4) === 15) break; } nums.push(NaN); }
    else if (x >= 32 && x <= 246) { nums.push(x - 139); i++; }
    else if (x >= 247 && x <= 250) { nums.push((x - 247) * 256 + b[i + 1] + 108); i += 2; }
    else if (x >= 251 && x <= 254) { nums.push(-(x - 251) * 256 - b[i + 1] - 108); i += 2; }
    else i++;
  }
  return out;
}
const int5 = (v) => [29, (v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const enc = (v) => (v >= -107 && v <= 107 ? [v + 139] : v >= 108 && v <= 1131 ? [((v - 108) >> 8) + 247, (v - 108) & 255] : v <= -108 && v >= -1131 ? [((-v - 108) >> 8) + 251, (-v - 108) & 255] : int5(v));

/* cff: Bytes der Tabelle 'CFF '; names: Glyphennamen in Glyphen-Reihenfolge (für cidNNNNN) */
export function toCIDKeyed(cff, ros, names) {
  const u = cff; const hdr = u[2];
  const nameIdx = readIndex(u, hdr), topIdx = readIndex(u, nameIdx.end), strIdx = readIndex(u, topIdx.end), gsubr = readIndex(u, strIdx.end);
  const top = readDict(topIdx.items[0]); const get = (op) => top.find((e) => e.op === op);
  if (get(1230)) return cff; /* schon CID */
  const csOff = get(17).nums[0]; const cs = readIndex(u, csOff); const nG = cs.items.length;
  const pr = get(18); const [pSize, pOff] = pr ? pr.nums : [0, 0];
  let privBytes = u.slice(pOff, pOff + pSize); const pd = readDict(privBytes); const subrs = pd.find((e) => e.op === 19);
  if (subrs) { const si = readIndex(u, pOff + subrs.nums[0]); privBytes = u.slice(pOff, si.end); }
  /* CIDs */
  const cids = []; const used = new Set([0]); cids[0] = 0;
  for (let g = 1; g < nG; g++) { const m = /^cid(\d+)$/i.exec((names && names[g]) || ''); let c = m ? +m[1] : g; if (used.has(c) || c > 65535) { c = g; while (used.has(c)) c++; } used.add(c); cids[g] = c; }
  const cidCount = Math.max(...cids) + 1;
  /* Strings */
  const strs = strIdx.items.slice(); const te = new TextEncoder(); const sid = (s) => { const k = strs.findIndex((x) => new TextDecoder().decode(x) === s); if (k >= 0) return 391 + k; strs.push(te.encode(s)); return 391 + strs.length - 1; };
  const fontName = new TextDecoder().decode(nameIdx.items[0] || new Uint8Array());
  const sR = sid(ros.registry), sO = sid(ros.ordering), sFD = sid(fontName + '-Generic');
  /* charset Format 2 (Bereiche fortlaufender CIDs) */
  const cset = [2]; for (let g = 1; g < nG;) { let n = 0; while (g + n + 1 < nG && cids[g + n + 1] === cids[g] + n + 1 && n < 65535) n++; cset.push(cids[g] >> 8, cids[g] & 255, n >> 8, n & 255); g += n + 1; }
  const fdsel = [3, 0, 1, 0, 0, 0, nG >> 8, nG & 255];
  /* Top DICT: ROS zuerst, Rest übernehmen ohne charset/Encoding/CharStrings/Private */
  const keep = top.filter((e) => ![15, 16, 17, 18].includes(e.op));
  const build = (o) => { const b = [...enc(sR), ...enc(sO), ...enc(ros.supplement), 12, 30]; for (const e of keep) b.push(...e.raw); b.push(...enc(cidCount), 12, 34, ...int5(o.charset), 15, ...int5(o.fdsel), 12, 37, ...int5(o.cs), 17, ...int5(o.fda), 12, 36); return new Uint8Array(b); };
  const head = u.slice(0, hdr); const nameB = writeIndex(nameIdx.items);
  const dummy = { charset: 0, fdsel: 0, cs: 0, fda: 0 }; const topLen = writeIndex([build(dummy)]).length;
  const strB = writeIndex(strs); const gB = writeIndex(gsubr.items); const csB = writeIndex(cs.items);
  const o = {}; let p = head.length + nameB.length + topLen + strB.length + gB.length;
  o.charset = p; p += cset.length; o.fdsel = p; p += fdsel.length; o.cs = p; p += csB.length; o.fda = p;
  const fdLen = writeIndex([new Uint8Array([...enc(sFD), 12, 38, ...int5(privBytes.length), ...int5(0), 18])]).length; const privAt = p + fdLen;
  const fdB = writeIndex([new Uint8Array([...enc(sFD), 12, 38, ...int5(privBytes.length), ...int5(privAt), 18])]);
  const parts = [head, nameB, writeIndex([build(o)]), strB, gB, new Uint8Array(cset), new Uint8Array(fdsel), csB, fdB, privBytes];
  const out = new Uint8Array(parts.reduce((s, x) => s + x.length, 0)); let q = 0; for (const x of parts) { out.set(x, q); q += x.length; }
  return out;
}
/* post-Tabelle Version 3 (CID-Schriften tragen keine Glyphennamen) */
export function post3(post) { const out = post.slice(0, 32); out[0] = 0; out[1] = 3; out[2] = 0; out[3] = 0; return out; }
