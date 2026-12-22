// OpenType-Layout: Feature-Code (AFDKO-Syntax, wie im Glyphs-Feature-Fenster) übersetzen und GSUB/GPOS schreiben.
// Unterstützt: languagesystem, Klassen, feature/lookup-Blöcke, script/language, lookupflag,
// sub (einfach, mehrfach, Alternativen, Ligaturen, kontextuell mit ' und lookup, ignore sub),
// pos (einzeln, Paare/enum, kontextuell, ignore pos, cursive, markClass mit pos base/ligature/mark), featureNames für ssXX.

// ---------- Binär-Helfer ----------
class W {
  constructor() { this.a = []; }
  u16(v) { if (v < 0 || v > 65535) throw new Error('Value out of range: ' + v); this.a.push((v >> 8) & 255, v & 255); }
  i16(v) { v = Math.round(v); this.u16(v < 0 ? v + 65536 : v); }
  u32(v) { this.a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  f2dot14(v) { this.i16(Math.max(-32768, Math.min(32767, Math.round(v * 16384)))); }
  tag(t) { t = (t + '    ').slice(0, 4); for (let i = 0; i < 4; i++) this.a.push(t.charCodeAt(i)); }
  raw(b) { for (let i = 0; i < b.length; i++) this.a.push(b[i]); }
  get length() { return this.a.length; }
  bytes() { return Uint8Array.from(this.a); }
}
// Tabelle mit Unter-Tabellen an Offsets (16 bit) zusammensetzen: head(w, offsets) schreibt den Kopf
function withChildren(headSize, children, writeHead) {
  let off = headSize; const offs = children.map((c) => { if (!c) return 0; const o = off; off += c.length; return o; });
  const w = new W(); writeHead(w, offs);
  if (w.length !== headSize) throw new Error('Header size mismatch (' + w.length + ' ≠ ' + headSize + ')');
  children.forEach((c) => c && w.raw(c));
  if (w.length > 65535 + 2000) throw new Error('Feature table too large.');
  return w.bytes();
}
function coverage(gids) {
  const g = [...new Set(gids)].sort((a, b) => a - b);
  const ranges = [];
  for (const x of g) { const r = ranges[ranges.length - 1]; if (r && r[1] === x - 1) r[1] = x; else ranges.push([x, x]); }
  const w = new W();
  if (ranges.length * 6 < g.length * 2) { w.u16(2); w.u16(ranges.length); let idx = 0; for (const [a, b] of ranges) { w.u16(a); w.u16(b); w.u16(idx); idx += b - a + 1; } }
  else { w.u16(1); w.u16(g.length); g.forEach((x) => w.u16(x)); }
  return w.bytes();
}
const sortedKeys = (m) => [...m.keys()].sort((a, b) => a - b);

// ---------- GSUB-Untertabellen ----------
// ReverseChainSingleSubst Format 1 (rsub)
function gsubReverse(back, map, ahead) {
  const keys = sortedKeys(map); const covs = [coverage(keys), ...back.slice().reverse().map(coverage), ...ahead.map(coverage)];
  const head = 6 + 2 * back.length + 2 + 2 * ahead.length + 2 + 2 * keys.length;
  return withChildren(head, covs, (w, o) => {
    w.u16(1); w.u16(o[0]); w.u16(back.length); for (let i = 0; i < back.length; i++) w.u16(o[1 + i]);
    w.u16(ahead.length); for (let i = 0; i < ahead.length; i++) w.u16(o[1 + back.length + i]);
    w.u16(keys.length); keys.forEach((k) => w.u16(map.get(k)));
  });
}
function gsubSingle(map /* Map gid->gid */) {
  const keys = sortedKeys(map); const cov = coverage(keys);
  return withChildren(6 + 2 * keys.length, [cov], (w, [c]) => { w.u16(2); w.u16(c); w.u16(keys.length); keys.forEach((k) => w.u16(map.get(k))); });
}
function gsubSeq(map /* Map gid->[gid] */, type) {
  const keys = sortedKeys(map); const cov = coverage(keys);
  const seqs = keys.map((k) => { const w = new W(); const v = map.get(k); w.u16(v.length); v.forEach((x) => w.u16(x)); return w.bytes(); });
  return withChildren(6 + 2 * keys.length, [cov, ...seqs], (w, offs) => { w.u16(1); w.u16(offs[0]); w.u16(keys.length); offs.slice(1).forEach((o) => w.u16(o)); });
}
function gsubLigature(ligs /* [[gids], lig] */) {
  const byFirst = new Map();
  for (const [comp, lig] of ligs) { if (!byFirst.has(comp[0])) byFirst.set(comp[0], []); byFirst.get(comp[0]).push([comp, lig]); }
  const keys = sortedKeys(byFirst); const cov = coverage(keys);
  const sets = keys.map((k) => {
    const list = byFirst.get(k).sort((a, b) => b[0].length - a[0].length);
    const ligTabs = list.map(([comp, lig]) => { const w = new W(); w.u16(lig); w.u16(comp.length); comp.slice(1).forEach((x) => w.u16(x)); return w.bytes(); });
    return withChildren(2 + 2 * ligTabs.length, ligTabs, (w, offs) => { w.u16(ligTabs.length); offs.forEach((o) => w.u16(o)); });
  });
  return withChildren(6 + 2 * keys.length, [cov, ...sets], (w, offs) => { w.u16(1); w.u16(offs[0]); w.u16(keys.length); offs.slice(1).forEach((o) => w.u16(o)); });
}
// Verkettete Kontext-Regel, Format 3 (GSUB 6 / GPOS 8)
function chainFormat3(back, input, ahead, records /* [[seqIndex, lookupIndex]] */) {
  const covs = [...back.slice().reverse(), ...input, ...ahead].map(coverage);
  const head = 2 + 2 + 2 * back.length + 2 + 2 * input.length + 2 + 2 * ahead.length + 2 + 4 * records.length;
  return withChildren(head, covs, (w, offs) => {
    let i = 0; w.u16(3);
    w.u16(back.length); for (let k = 0; k < back.length; k++) w.u16(offs[i++]);
    w.u16(input.length); for (let k = 0; k < input.length; k++) w.u16(offs[i++]);
    w.u16(ahead.length); for (let k = 0; k < ahead.length; k++) w.u16(offs[i++]);
    w.u16(records.length); records.forEach(([s, l]) => { w.u16(s); w.u16(l); });
  });
}
// ---------- GPOS-Untertabellen ----------
const VF = { xPla: 1, yPla: 2, xAdv: 4, yAdv: 8 };
function vfOf(vals) { let f = 0; for (const v of vals) for (const k in VF) if (v[k]) f |= VF[k]; return f || VF.xAdv; }
function writeValue(w, fmt, v) { for (const k of ['xPla', 'yPla', 'xAdv', 'yAdv']) if (fmt & VF[k]) w.i16(v[k] || 0); }
function vrSize(fmt) { let n = 0; for (const k in VF) if (fmt & VF[k]) n += 2; return n; }
const DEVF = { xPla: 0x10, yPla: 0x20, xAdv: 0x40, yAdv: 0x80 };
function devFmt(vals) { let f = 0; for (const v of vals) if (v.dev) for (const k in DEVF) if (v.dev[k] != null) f |= DEVF[k]; return f; }
function devSize(fmt) { let n = 0; for (const k in DEVF) if (fmt & DEVF[k]) n += 2; return n; }
/* VariationIndex-Tabelle (Device mit deltaFormat 0x8000) */
function varIndexTable(ix) { const w = new W(); w.u16(0); w.u16(ix); w.u16(0x8000); return w.bytes(); }
// ValueRecord mit Geräte-Offsets; devOff(ix) liefert den Offset relativ zur Basis
function writeValueDev(w, fmt, df, v, devOff) { writeValue(w, fmt, v); for (const k of ['xPla', 'yPla', 'xAdv', 'yAdv']) if (df & DEVF[k]) w.u16(v.dev && v.dev[k] != null ? devOff(v.dev[k]) : 0); }
function gposSingle(map /* Map gid->value */) {
  const keys = sortedKeys(map); const vals = keys.map((k) => map.get(k)); const fmt = vfOf(vals); const df = devFmt(vals); const cov = coverage(keys);
  if (!df) return withChildren(8 + vrSize(fmt) * keys.length, [cov], (w, [c]) => { w.u16(2); w.u16(c); w.u16(fmt); w.u16(keys.length); keys.forEach((k) => writeValue(w, fmt, map.get(k))); });
  const ixs = [...new Set(vals.flatMap((v) => (v.dev ? Object.values(v.dev).filter((x) => x != null) : [])))];
  return withChildren(8 + (vrSize(fmt) + devSize(df)) * keys.length, [cov, ...ixs.map(varIndexTable)], (w, offs) => { const at = (ix) => offs[1 + ixs.indexOf(ix)]; w.u16(2); w.u16(offs[0]); w.u16(fmt | df); w.u16(keys.length); vals.forEach((v) => writeValueDev(w, fmt, df, v, at)); });
}
function gposPairs(pairs /* Map l -> Map r -> value */) {
  const lefts = sortedKeys(pairs); const all = []; for (const l of lefts) for (const v of pairs.get(l).values()) all.push(v);
  const fmt = vfOf(all), df = devFmt(all), sz = vrSize(fmt) + devSize(df);
  // in Stücke teilen, damit Offsets < 64 KB bleiben
  const chunks = []; let cur = [], size = 0;
  for (const l of lefts) { const s = 2 + pairs.get(l).size * (2 + sz + (df ? 18 : 0)); if (size + s > 50000 && cur.length) { chunks.push(cur); cur = []; size = 0; } cur.push(l); size += s; }
  if (cur.length) chunks.push(cur);
  return chunks.map((ls) => {
    /* Geräte-Offsets zählen ab Beginn des PairSets (wie HarfBuzz/fontTools): die VariationIndex-Tabellen hängen am PairSet */
    const setsB = ls.map((l) => { const m = pairs.get(l); const rs = sortedKeys(m); const w = new W(); w.u16(rs.length);
      const ixs = df ? [...new Set(rs.flatMap((r) => { const v = m.get(r); return v.dev ? Object.values(v.dev).filter((x) => x != null) : []; }))] : []; const head = 2 + rs.length * (2 + sz);
      rs.forEach((r) => { w.u16(r); writeValueDev(w, fmt, df, m.get(r), (ix) => head + 6 * ixs.indexOf(ix)); }); for (const ix of ixs) w.raw(varIndexTable(ix)); return w.bytes(); });
    return withChildren(10 + 2 * ls.length, [coverage(ls), ...setsB], (w, offs) => { w.u16(1); w.u16(offs[0]); w.u16(fmt | df); w.u16(0); w.u16(ls.length); offs.slice(1).forEach((o) => w.u16(o)); });
  });
}
const anchorTab = (x, y) => { const w = new W(); w.u16(1); w.i16(x); w.i16(y); return w.bytes(); };
// MarkBase (4), MarkLig (5), MarkMark (6) aus Feature-Code mit markClass
function anchorTable(a) { const w = new W(); w.u16(1); w.i16(a[0]); w.i16(a[1]); return w.bytes(); }
function markArrayOf(marks /* [[gid, classIdx, [x,y]]] sortiert */) {
  const w = new W(); w.u16(marks.length); let off = 2 + marks.length * 4; const an = marks.map((m) => anchorTable(m[2]));
  marks.forEach((m, i) => { w.u16(m[1]); w.u16(off); off += an[i].length; }); an.forEach((a) => w.raw(a)); return w.bytes();
}
// rows: [[anchor|null x classCount]] -> AnchorMatrix (BaseArray/Mark2Array/LigatureAttach)
function anchorMatrix(rows, classCount) {
  const w = new W(); w.u16(rows.length); let off = 2 + rows.length * classCount * 2; const ts = [];
  for (const r of rows) for (let c = 0; c < classCount; c++) { if (r[c]) { const t = anchorTable(r[c]); ts.push(t); w.u16(off); off += t.length; } else w.u16(0); }
  ts.forEach((t) => w.raw(t)); return w.bytes();
}
export function gposMarkAttach(type, marks /* Map gid -> [cls, anchor] */, bases /* Map gid -> rows: type 5: [[anchors per class] per component], sonst [anchors per class] */, classCount) {
  const mk = sortedKeys(marks), bk = sortedKeys(bases);
  const mc = coverage(mk), bc = coverage(bk);
  const ma = markArrayOf(mk.map((g) => [g, marks.get(g)[0], marks.get(g)[1]]));
  let ba;
  if (type === 5) {
    const atts = bk.map((g) => anchorMatrix(bases.get(g), classCount));
    const w = new W(); w.u16(atts.length); let off = 2 + atts.length * 2; atts.forEach((a) => { w.u16(off); off += a.length; }); atts.forEach((a) => w.raw(a)); ba = w.bytes();
  } else ba = anchorMatrix(bk.map((g) => bases.get(g)), classCount);
  const h = 12; const w = new W();
  w.u16(1); w.u16(h); w.u16(h + mc.length); w.u16(classCount); w.u16(h + mc.length + bc.length); w.u16(h + mc.length + bc.length + ma.length);
  w.raw(mc); w.raw(bc); w.raw(ma); w.raw(ba); return w.bytes();
}
export function gposCursive(entries /* Map gid -> {entry:[x,y], exit:[x,y]} */) {
  const keys = sortedKeys(entries); const cov = coverage(keys);
  const anchors = []; keys.forEach((k) => { const e = entries.get(k); anchors.push(e.entry ? anchorTab(...e.entry) : null, e.exit ? anchorTab(...e.exit) : null); });
  return withChildren(6 + 4 * keys.length, [cov, ...anchors], (w, offs) => { w.u16(1); w.u16(offs[0]); w.u16(keys.length); for (let i = 0; i < keys.length; i++) { w.u16(offs[1 + 2 * i]); w.u16(offs[2 + 2 * i]); } });
}

// ---------- Tabelle GSUB/GPOS ----------
// lookups: [{type, flag, markFilterSet?, subtables:[bytes]}]
// features: [{tag, lookups:[idx], params?: bytes}] ; langSys: [{script, lang, features:[featureIdx], required?}]
export function writeLayoutTable(lookups, features, langSys, fvars, isGPOS) {
  // Wird die Lookup-Liste zu groß für 16-bit-Offsets, werden alle Lookups wie bei feaLib/fontmake zu
  // Extension-Lookups (GPOS 9 / GSUB 7): die Untertabellen liegen dann am Tabellenende (32-bit-Offsets).
  const plain = lookups.map((lk) => 6 + 2 * lk.subtables.length + (lk.markFilterSet !== undefined ? 2 : 0) + lk.subtables.reduce((s, b) => s + b.length, 0));
  const useExt = lookups.some((lk) => lk.ext) /* „Use Extension Kerning“ */ || plain.some((x) => x > 65535) || plain.reduce((a, b) => a + b, 0) + 2 + 2 * lookups.length > 65535;
  if (lookups.some((lk) => lk.subtables.some((b) => b.length > 65535))) throw new Error('A single subtable is too large (over 64 KB).');
  const extType = isGPOS ? 9 : 7;
  const lookupBytes = lookups.map((lk) => {
    const n = lk.subtables.length, hasMF = lk.markFilterSet !== undefined;
    const head = 6 + 2 * n + (hasMF ? 2 : 0);
    if (useExt) {
      const exts = lk.subtables.map(() => { const e = new W(); e.u16(1); e.u16(lk.type); e.u32(0); return e.bytes(); });
      return withChildren(head, exts, (w, offs) => { w.u16(extType); w.u16((lk.flag || 0) | (hasMF ? 0x10 : 0)); w.u16(n); offs.forEach((o) => w.u16(o)); if (hasMF) w.u16(lk.markFilterSet); });
    }
    return withChildren(head, lk.subtables, (w, offs) => { w.u16(lk.type); w.u16((lk.flag || 0) | (hasMF ? 0x10 : 0)); w.u16(n); offs.forEach((o) => w.u16(o)); if (hasMF) w.u16(lk.markFilterSet); });
  });
  // Feature-Liste (nach Tag sortiert)
  const fOrder = features.map((f, i) => i).sort((a, b) => (features[a].tag < features[b].tag ? -1 : features[a].tag > features[b].tag ? 1 : a - b));
  const newIndex = new Map(fOrder.map((old, i) => [old, i]));
  const fTabs = fOrder.map((i) => {
    const f = features[i];
    const params = f.params || null;
    const head = 4 + 2 * f.lookups.length;
    const w = new W(); w.u16(params ? head : 0); w.u16(f.lookups.length); f.lookups.forEach((l) => w.u16(l)); if (params) w.raw(params);
    return w.bytes();
  });
  const fl = withChildren(2 + 6 * fTabs.length, fTabs, (w, offs) => { w.u16(fTabs.length); fOrder.forEach((i, k) => { w.tag(features[i].tag); w.u16(offs[k]); }); });
  // Skript-Liste
  const scripts = [...new Set(langSys.map((l) => l.script))].sort();
  const lsTab = (l) => { const idx = l.features.map((i) => newIndex.get(i)).sort((a, b) => a - b); const w = new W(); w.u16(0); w.u16(l.required !== undefined ? newIndex.get(l.required) : 0xffff); w.u16(idx.length); idx.forEach((i) => w.u16(i)); return w.bytes(); };
  const scriptTabs = scripts.map((s) => {
    const def = langSys.find((l) => l.script === s && l.lang === 'dflt');
    const langs = langSys.filter((l) => l.script === s && l.lang !== 'dflt').sort((a, b) => (a.lang < b.lang ? -1 : 1));
    const children = [def ? lsTab(def) : null, ...langs.map(lsTab)];
    return withChildren(4 + 6 * langs.length, children, (w, offs) => { w.u16(offs[0]); w.u16(langs.length); langs.forEach((l, i) => { w.tag(l.lang); w.u16(offs[i + 1]); }); });
  });
  const sl = withChildren(2 + 6 * scripts.length, scriptTabs, (w, offs) => { w.u16(scripts.length); scripts.forEach((s, i) => { w.tag(s); w.u16(offs[i]); }); });
  const ll = withChildren(2 + 2 * lookupBytes.length, lookupBytes, (w, offs) => { w.u16(lookupBytes.length); offs.forEach((o) => w.u16(o)); });
  if (fvars && fvars.length) {
    // GSUB/GPOS 1.1 mit FeatureVariations (z. B. Bracket-Ebenen über „rvrn“)
    const fv = writeFeatureVariations(fvars.map((r) => ({ conds: r.conds, subs: r.subs.map((x) => ({ featureIndex: newIndex.get(x.featureIndex), lookups: x.lookups })) })));
    const hl = 14; const llStart = hl + sl.length + fl.length; const extData = useExt ? placeExt(ll, llStart) : null;
    let off = llStart + ll.length + (extData ? extData.length : 0); while (off % 2) off++;
    const w = new W(); w.u16(1); w.u16(1); w.u16(hl); w.u16(hl + sl.length); w.u16(llStart); w.u32(off);
    w.raw(sl); w.raw(fl); w.raw(ll); if (extData) w.raw(extData); while (w.length < off) w.u8(0); w.raw(fv);
    return w.bytes();
  }
  const llStart0 = 10 + sl.length + fl.length; const extData0 = useExt ? placeExt(ll, llStart0) : null;
  const w = new W(); w.u16(1); w.u16(0); w.u16(10); w.u16(10 + sl.length); w.u16(llStart0);
  w.raw(sl); w.raw(fl); w.raw(ll); if (extData0) w.raw(extData0);
  return w.bytes();
  // Untertabellen hinter die Lookup-Liste legen und die 32-bit-Offsets der Extension-Untertabellen eintragen
  function placeExt(llBytes, llAbs) {
    const dv = new DataView(llBytes.buffer, llBytes.byteOffset, llBytes.byteLength);
    let pad = (llAbs + llBytes.length) % 2; const parts = []; let cur = llAbs + llBytes.length + pad; if (pad) parts.push(new Uint8Array(1));
    const nL = dv.getUint16(0);
    for (let k = 0; k < nL; k++) {
      const lo = dv.getUint16(2 + 2 * k); const n = dv.getUint16(lo + 4);
      for (let i = 0; i < n; i++) {
        const eo = lo + dv.getUint16(lo + 6 + 2 * i);
        const sub = lookups[k].subtables[i];
        dv.setUint32(eo + 4, cur - (llAbs + eo));
        parts.push(sub); cur += sub.length;
        if (sub.length % 2) { parts.push(new Uint8Array(1)); cur += 1; }
      }
    }
    const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
}
function writeFeatureVariations(records) {
  // records: [{conds: [{axis, min, max}] (normalisiert), subs: [{featureIndex, lookups}]}]
  const parts = records.map((r) => {
    const cs = new W(); cs.u16(r.conds.length); let o = 2 + 4 * r.conds.length; for (let i = 0; i < r.conds.length; i++) { cs.u32(o); o += 8; }
    for (const c of r.conds) { cs.u16(1); cs.u16(c.axis); cs.f2dot14(c.min); cs.f2dot14(c.max); }
    const fts = new W(); fts.u16(1); fts.u16(0); fts.u16(r.subs.length); let fo = 6 + 6 * r.subs.length;
    const subs = r.subs.slice().sort((a, b) => a.featureIndex - b.featureIndex);
    for (const x of subs) { fts.u16(x.featureIndex); fts.u32(fo); fo += 4 + 2 * x.lookups.length; }
    for (const x of subs) { fts.u16(0); fts.u16(x.lookups.length); x.lookups.forEach((l) => fts.u16(l)); }
    return { cs: cs.bytes(), fts: fts.bytes() };
  });
  const w = new W(); w.u16(1); w.u16(0); w.u32(records.length);
  let o = 8 + 8 * records.length;
  for (const p of parts) { w.u32(o); o += p.cs.length; w.u32(o); o += p.fts.length; }
  for (const p of parts) { w.raw(p.cs); w.raw(p.fts); }
  return w.bytes();
}

// ---------- Feature-Code lesen ----------
function tokenize(src) {
  const toks = []; let i = 0; const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"') { let j = i + 1; while (j < n && src[j] !== '"') j++; toks.push({ o: i, s: src.slice(i + 1, j), str: true }); i = j + 1; continue; }
    if ('{}[];\'<>,=()-'.includes(c) && !(c === '-' && /[\w.]/.test(src[i - 1] || '') && /[\w.]/.test(src[i + 1] || ''))) {
      if (c === '-' && /\d/.test(src[i + 1] || '') && !/[\w.\]]/.test(src[i - 1] || '')) { let j = i + 1; while (j < n && /[\d.]/.test(src[j])) j++; toks.push({ o: i, s: src.slice(i, j) }); i = j; continue; }
      toks.push({ o: i, s: c, p: true }); i++; continue;
    }
    let j = i; while (j < n && !/[\s{}\[\];'<>,=()#"]/.test(src[j])) j++;
    if (j === i) j = i + 1;
    toks.push({ o: i, s: src.slice(i, j) }); i = j;
  }
  return toks;
}

// Hauptfunktion: liefert {gsub, gpos, warnings, kernPairs, ssNames, features:[tags]}
// opts: {glyphNames, gid(name), normalize(name), autoLookups: {gpos:[...]}, markGlyphs:Set}
let classProvider = null; /* Oberfläche: liefert die Kerning-Gruppen der offenen Schrift für Prüfungen ohne fontbuilder */
export function setKernClassProvider(fn) { classProvider = fn; }
let includeProvider = null; /* (pfad) → Text der .fea-Datei oder null */
export function setIncludeProvider(fn) { includeProvider = fn; }
export function kernGroupClasses(glyphs /* [{name, leftGroup, rightGroup}] */) { const o = {}; for (const g of glyphs) { if (g.rightGroup) (o['@MMK_L_' + g.rightGroup] = o['@MMK_L_' + g.rightGroup] || []).push(g.name); if (g.leftGroup) (o['@MMK_R_' + g.leftGroup] = o['@MMK_R_' + g.leftGroup] || []).push(g.name); } return o; }
export function compileFeatures(code, opts) {
  const warnings = opts.warnings || [];
  const names = new Set(opts.glyphNames);
  const norm = opts.normalize || ((x) => x);
  const classes = {};
  /* Kerning-Gruppen wie in Glyphs als @MMK_L_<rechte Gruppe> / @MMK_R_<linke Gruppe> im Feature-Code nutzbar (eigene Definitionen gewinnen) */
  { const kg = opts.kernGroups || (classProvider ? classProvider() : null); if (kg) for (const k in kg) classes[k] = kg[k].filter((n) => names.has(n)); }
  const langsystems = [];
  const toks = tokenize(code || '');
  let p = 0;
  const peek = (o = 0) => toks[p + o] && toks[p + o].s;
  const next = () => { if (p >= toks.length + 1) { const ln = lineAt(toks.length - 1); const e = new Error((ln ? 'Line ' + ln + ': ' : '') + 'Unexpected end of code'); e.line = ln; throw e; } return toks[p++] && toks[p - 1].s; }; /* hinter dem Ende abbrechen, sonst hängen Schleifen wie „lookup X“ ohne { */
  const lineAt = (k) => { const tk = toks[Math.min(k, toks.length - 1)]; return tk && tk.o != null ? (code || '').slice(0, tk.o).split('\n').length : null; };
  const expect = (s) => { const t = next(); if (t !== s) { const ln = lineAt(p - 1); if (t === '}') p--; /* „}“ bleibt stehen, damit der Block sauber endet (keine Folgefehler) */ const e = new Error((ln ? 'Line ' + ln + ': ' : '') + 'Expected “' + s + '”, found “' + (t || 'end') + '”'); e.line = ln; throw e; } };
  const missing = new Set();
  const glyph = (t) => { if (names.has(t)) return t; const n = norm(t); if (names.has(n)) return n; if (t.startsWith('\\') && names.has(t.slice(1))) return t.slice(1); missing.add(t); return null; };
  // Glyphenklasse oder einzelner Glyph -> Liste von Namen (Reihenfolge bleibt)
  const readClass = () => {
    const t = next();
    if (t === '[') {
      const out = [];
      while (peek() !== ']' && peek() !== undefined) {
        const a = next();
        if (a.startsWith('@')) { out.push(...(classes[a] || warnClass(a))); continue; }
        if (peek() === '-' && peek(1) !== ']') { next(); const b = next(); out.push(...range(a, b)); continue; }
        if (a.includes('-') && !names.has(a) && !names.has(norm(a))) { const [x, y] = a.split('-'); if (x && y) { out.push(...range(x, y)); continue; } }
        const g = glyph(a); if (g) out.push(g);
      }
      expect(']'); return out;
    }
    if (t && t.startsWith('@')) return classes[t] || warnClass(t);
    if (t === 'NULL') return [];
    const g = glyph(t); return g ? [g] : [];
  };
  const warnClass = (c) => { warnings.push('Feature code: unknown class ' + c + '.'); return []; };
  const range = (a, b) => {
    // a-z, A-Z, a.sc-z.sc, uni0041-uni005A, cid
    const m1 = a.match(/^(.*?)([A-Za-z0-9])(\.[\w.]+)?$/), m2 = b.match(/^(.*?)([A-Za-z0-9])(\.[\w.]+)?$/);
    const out = [];
    const hex1 = a.match(/^uni([0-9A-F]{4})(.*)$/), hex2 = b.match(/^uni([0-9A-F]{4})(.*)$/);
    if (hex1 && hex2) { for (let c = parseInt(hex1[1], 16); c <= parseInt(hex2[1], 16); c++) { const g = glyph('uni' + c.toString(16).toUpperCase().padStart(4, '0') + hex1[2]); if (g) out.push(g); } return out; }
    if (m1 && m2 && m1[1] === m2[1] && (m1[3] || '') === (m2[3] || '')) {
      for (let c = m1[2].charCodeAt(0); c <= m2[2].charCodeAt(0); c++) { const nm = m1[1] + String.fromCharCode(c) + (m1[3] || ''); if (names.has(nm)) out.push(nm); }
      return out;
    }
    warnings.push('Feature code: range ' + a + '-' + b + ' not understood.'); return out;
  };

  // Ergebnis-Strukturen
  const L = { GSUB: [], GPOS: [] }; // lookups
  const named = {}; // name -> {table, idx}
  const feats = []; // {tag, table, script, lang, lookups:[{table, idx}]}
  const kernPairs = [];
  const ssNames = {}; const tables = {}; const cvParams = {};
  const aaltFrom = [];
  const featureTagsSeen = new Set();
  const gid = opts.gid;

  // Lookup-Bausteine
  const newLookup = (table, kind, flag, markFilterSet) => { const lk = { table, kind, flag: flag || 0, markFilterSet, rules: [] }; L[table].push(lk); return lk; };

  // Kontext innerhalb eines Feature- oder Lookup-Blocks
  function block(ctx, endName) {
    // ctx: {feature?, lookupName?, flag, cur: aktuelles Lookup, script, lang}
    while (peek() !== '}' && peek() !== undefined) statement(ctx);
    expect('}');
    if (peek() === ';') { p++; return; } /* Name am Blockende darf fehlen (} ;) wie in Glyphs */
    const nm = next(); if (endName && nm !== endName) warnings.push('Features: block end “' + nm + '” does not match “' + endName + '”.');
    expect(';');
  }
  const useLookup = (ctx, table, kind) => {
    if (ctx.cur && ctx.cur.table === table && ctx.cur.kind === kind && ctx.cur.flag === ctx.flag && ctx.cur.markFilterSet === ctx.mfs) return ctx.cur;
    if (ctx.lookupName && ctx.cur && ctx.cur.rules.length) { warnings.push('Features: lookup “' + ctx.lookupName + '” mixes rule types; it is split.'); }
    const lk = newLookup(table, kind, ctx.flag, ctx.mfs); if (ctx.ext) lk.ext = true; /* useExtension */
    ctx.cur = lk;
    if (ctx.lookupName) { ctx.created.push({ table, idx: L[table].length - 1 }); if (!named[ctx.lookupName]) named[ctx.lookupName] = []; named[ctx.lookupName].push({ table, idx: L[table].length - 1 }); }
    if (ctx.feature) attach(ctx, { table, idx: L[table].length - 1 });
    return lk;
  };
  const attach = (ctx, ref) => {
    for (const sl of ctx.targets()) {
      let f = feats.find((x) => x.tag === ctx.feature && x.script === sl[0] && x.lang === sl[1] && x.table === ref.table);
      if (!f) { f = { tag: ctx.feature, table: ref.table, script: sl[0], lang: sl[1], lookups: [] }; feats.push(f); }
      if (!f.lookups.some((r) => r.idx === ref.idx)) f.lookups.push(ref);
    }
  };
  // Variable Werte wie Glyphs: „10 (wdth:80) 20“ bzw. „<10 50 20 0 (wdth:80) 30 40 60 0>“ – für die Instanz an opts.location gewählt
  const varLoc = () => { expect('('); let txt = ''; while (peek() !== ')' && peek() !== undefined) txt += next() + ' '; expect(')'); const loc = {}; for (const m of txt.replace(/\s*:\s*/g, ':').matchAll(/(\w{1,4}):(-?[\d.]+)/g)) loc[m[1]] = +m[2]; return loc; };
  const pickVar = (groups) => { // groups: [{loc|null, nums}]
    if (groups.length === 1) return groups[0].nums; const L = opts.variableFont ? opts.defaultLocation || null : opts.location || null; if (!L) { return groups[0].nums; }
    const exact = groups.find((g) => g.loc && Object.keys(g.loc).every((k) => L[k] === g.loc[k])); if (exact) return exact.nums;
    const tags = [...new Set(groups.flatMap((g) => (g.loc ? Object.keys(g.loc) : [])))];
    if (tags.length === 1 && L[tags[0]] != null && opts.defaultLocation && opts.defaultLocation[tags[0]] != null) { const T = tags[0], x = L[T];
      const pts = groups.map((g) => [g.loc ? g.loc[T] : opts.defaultLocation[T], g.nums]).sort((a, b) => a[0] - b[0]);
      if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
      for (let i = 0; i < pts.length - 1; i++) if (x <= pts[i + 1][0]) { const t = (x - pts[i][0]) / ((pts[i + 1][0] - pts[i][0]) || 1); return pts[i][1].map((v, k) => Math.round(v + ((pts[i + 1][1][k] ?? 0) - v) * t)); } }
    return groups[0].nums;
  };
  let varNoted = false; const varNote = () => { if (!varNoted) { varNoted = true; warnings.push('Features: variable positioning values (… (wght:700) …) are used at the default location in the variable font; static instances get the interpolated value.'); } };
  const valueRecord = () => {
    if (peek() === '<') {
      next(); const groups = [{ loc: null, nums: [] }];
      if (peek(1) === '>' && valueDefs[peek()]) { const v = valueDefs[next()]; expect('>'); return { ...v }; }
      while (peek() !== '>' && peek() !== undefined) { if (peek() === '(') { groups.push({ loc: varLoc(), nums: [] }); continue; } const t = next(); const nums = groups[groups.length - 1].nums; if (t === 'NULL') { nums.push(0); continue; } if (isNaN(+t)) throw new Error('Value record “<' + t + '” not understood'); nums.push(+t); }
      expect('>');
      const nums = pickVar(groups);
      if (nums.length === 1) return markVar({ xAdv: nums[0] }, groups);
      return markVar({ xPla: nums[0] || 0, yPla: nums[1] || 0, xAdv: nums[2] || 0, yAdv: nums[3] || 0 }, groups);
    }
    const t = next(); if (isNaN(+t)) throw new Error('Expected a number, found “' + t + '”');
    const groups = [{ loc: null, nums: [+t] }]; while (peek() === '(') { const loc = varLoc(); const u = next(); if (isNaN(+u)) throw new Error('Expected a number after (…), found “' + u + '”'); groups.push({ loc, nums: [+u] }); }
    return markVar({ xAdv: pickVar(groups)[0] }, groups);
  };
  /* variable Werte nummerieren: jeder Master-Bau hat dieselbe Reihenfolge, der variable Font holt sich so die Werte der anderen Master (GDEF-Variationen) */
  const varVals = []; const markVar = (v, groups) => { if (groups.length > 1) { v.vk = varVals.length; varVals.push(v); } return v; };
  const valueDefs = {}, anchorDefs = {};
  const anchorRec = () => { expect('<'); expect('anchor'); const x = next(); if (x === 'NULL') { expect('>'); return null; } if (isNaN(+x)) { if (!anchorDefs[x]) throw new Error('Unknown anchor “' + x + '”'); expect('>'); return anchorDefs[x].slice(); } const y = next(); while (peek() !== '>') next(); expect('>'); return [+x, +y]; };

  // Folge mit Markierungen lesen: [{glyphs, marked, lookups:[name], value}]
  const readSeq = (isPos) => {
    const items = [];
    while (!['by', 'from', ';', ',', '}'].includes(peek()) && peek() !== undefined) { /* „}“ beendet auch: sonst werden „}“ und der Feature-Name bei fehlendem ; zu Glyphen */
      if (peek() === '<' && isPos) { if (items.length) items[items.length - 1].value = valueRecord(); else throw new Error('Value record without glyph'); continue; }
      if (/^-?\d/.test(peek()) && isPos) { const v = valueRecord(); if (items.length) items[items.length - 1].value = v; continue; }
      const gl = readClass(); const it = { glyphs: gl, marked: false, lookups: [] };
      if (peek() === "'") { next(); it.marked = true; }
      while (peek() === 'lookup') { next(); it.lookups.push(next()); }
      items.push(it);
    }
    return items;
  };

  function subRule(ctx, ignore, reverse) {
    if (reverse) {
      const seq = readSeq(false); let to = null;
      if (peek() === 'by') { next(); to = readClass(); }
      expect(';');
      let i = seq.findIndex((x) => x.marked); if (i < 0) { if (seq.length !== 1) throw new Error('rsub: marked glyph (\') missing'); i = 0; }
      if (seq.filter((x) => x.marked).length > 1) throw new Error('rsub: only one marked glyph allowed');
      const inp = seq[i].glyphs; let out = to || [];
      if (to && to.length === 1 && inp.length > 1) out = inp.map(() => to[0]);
      if (to && out.length !== inp.length) throw new Error('rsub: classes of different length');
      const lk = useLookup(ctx, 'GSUB', 8);
      lk.rules.push({ back: seq.slice(0, i).map((x) => x.glyphs), input: inp, ahead: seq.slice(i + 1).map((x) => x.glyphs), subst: to ? out : null });
      return;
    }
    const parts = [readSeq(false)];
    if (ignore) { while (peek() === ',') { next(); parts.push(readSeq(false)); } expect(';'); for (const seq of parts) contextual(ctx, 'GSUB', seq, null); return; }
    const left = parts[0];
    if (peek() === 'from') {
      next(); const alts = readClass(); expect(';');
      const lk = useLookup(ctx, 'GSUB', 3);
      for (const g of left[0].glyphs) lk.rules.push([g, alts]);
      return;
    }
    if (peek() === ';' && left.some((x) => x.marked)) { next(); contextual(ctx, 'GSUB', left, null); return; }
    expect('by'); const right = []; while (peek() !== ';' && peek() !== '}' && peek() !== undefined) right.push(readClass()); expect(';');
    const marked = left.some((x) => x.marked);
    if (marked) { contextual(ctx, 'GSUB', left, right); return; }
    plainSub(ctx, left.map((x) => x.glyphs), right);
  }
  function plainSub(ctx, left, right, targetLookup) {
    if (left.length === 1 && right.length === 1 && right[0].length === 0) { const lk = targetLookup || useLookup(ctx, 'GSUB', 2); for (const g of left[0]) lk.rules.push([g, []]); return lk; } /* by NULL: Glyphe entfernen */
    if (left.length === 1 && right.length === 1) {
      const from = left[0]; let to = right[0];
      if (to.length === 1 && from.length > 1) to = from.map(() => right[0][0]);
      if (!from.length || !to.length) return; /* fehlende Glyphe ist schon gemeldet – keine Folgewarnung */
      if (from.length !== to.length) { warnings.push('Feature code: classes of different length (' + from.length + ' ≠ ' + to.length + ').'); return; }
      const lk = targetLookup || useLookup(ctx, 'GSUB', 1);
      from.forEach((f, i) => lk.rules.push([f, to[i]]));
      return lk;
    }
    if (left.length > 1 && right.length === 1) {
      if (right[0].length !== 1) { warnings.push('Feature code: a ligature must be a single glyph.'); return; }
      const lk = targetLookup || useLookup(ctx, 'GSUB', 4);
      const combos = left.reduce((acc, cls) => acc.flatMap((a) => cls.map((g) => a.concat([g]))), [[]]);
      for (const c of combos) lk.rules.push([c, right[0][0]]);
      return lk;
    }
    if (left.length === 1 && right.length >= 1) {
      const lk = targetLookup || useLookup(ctx, 'GSUB', 2);
      /* Klassen in der Mehrfach-Ersetzung paaren sich der Reihe nach; einzelne Glyphen wiederholen sich (wie Glyphs) */
      left[0].forEach((g, k) => lk.rules.push([g, right.map((r) => (r.length > 1 ? r[k % r.length] : r[0]))]));
      if (right.some((r) => r.length > 1 && r.length !== left[0].length)) warnings.push('Features: classes in a multiple substitution must have the same number of glyphs.');
      return lk;
    }
    warnings.push('Feature code: substitution not understood.');
  }
  // Kontext-Regel: seq mit markierten Teilen; right = Ersetzung (inline) oder null
  function contextual(ctx, table, seq, right, posValues) {
    if (!seq.some((x) => x.marked)) {
      // ignore-Regel ohne Markierung: erster Glyph gilt als markiert
      if (seq.length) seq[0].marked = true;
    }
    const first = seq.findIndex((x) => x.marked); let last = first; while (last + 1 < seq.length && seq[last + 1].marked) last++;
    const back = seq.slice(0, first).map((x) => x.glyphs), input = seq.slice(first, last + 1), ahead = seq.slice(last + 1).map((x) => x.glyphs);
    const lk = useLookup(ctx, table, table === 'GSUB' ? 6 : 8);
    const records = [];
    if (right) {
      // Inline-Ersetzung: anonymes Lookup
      const anon = { table: 'GSUB', kind: 0, flag: ctx.flag, markFilterSet: ctx.mfs, rules: [] }; L.GSUB.push(anon);
      const kind = input.length > 1 ? 4 : right.length > 1 || (right.length === 1 && right[0].length === 0) ? 2 : 1; anon.kind = kind;
      plainSub(ctx, input.map((x) => x.glyphs), right, anon);
      records.push([0, { lookup: anon }]);
    } else if (posValues) {
      input.forEach((it, i) => { if (it.value) { const anon = { table: 'GPOS', kind: 1, flag: ctx.flag, markFilterSet: ctx.mfs, rules: [] }; L.GPOS.push(anon); for (const g of it.glyphs) anon.rules.push([g, it.value]); records.push([i, { lookup: anon }]); } });
    }
    input.forEach((it, i) => it.lookups.forEach((nm) => records.push([i, { name: nm }])));
    lk.rules.push({ back, input: input.map((x) => x.glyphs), ahead, records });
  }
  function posRule(ctx, ignore, enumerated) {
    if (peek() === 'cursive') {
      next(); const cls = readClass(); const entry = anchorRec(), exit = anchorRec(); expect(';');
      const lk = useLookup(ctx, 'GPOS', 3); for (const g of cls) lk.rules.push([g, { entry, exit }]); return;
    }
    if (['base', 'mark', 'ligature'].includes(peek())) { const k = next(); markAttach(ctx, k === 'base' ? 4 : k === 'ligature' ? 5 : 6); return; }
    const parts = [readSeq(true)];
    if (ignore) { while (peek() === ',') { next(); parts.push(readSeq(true)); } expect(';'); for (const seq of parts) contextual(ctx, 'GPOS', seq, null); return; }
    expect(';');
    const seq = parts[0];
    if (seq.some((x) => x.marked)) { contextual(ctx, 'GPOS', seq, null, true); return; }
    if (seq.length === 1 && seq[0].value) { const lk = useLookup(ctx, 'GPOS', 1); for (const g of seq[0].glyphs) lk.rules.push([g, seq[0].value]); return; }
    if (seq.length === 2) {
      const v = seq[1].value || seq[0].value; if (!v) throw new Error('Pair positioning without value');
      if (ctx.feature === 'kern' && !ctx.lookupName && ctx.flag === 0 && !v.xPla && !v.yPla && !v.yAdv) { for (const l of seq[0].glyphs) for (const r of seq[1].glyphs) kernPairs.push({ left: l, right: r, value: v.xAdv, enumerated }); return; }
      const lk = useLookup(ctx, 'GPOS', 2); for (const l of seq[0].glyphs) for (const r of seq[1].glyphs) lk.rules.push([l, r, v]); return;
    }
    throw new Error('Positioning not understood');
  }
  const FLAGS = { RightToLeft: 1, IgnoreBaseGlyphs: 2, IgnoreLigatures: 4, IgnoreMarks: 8 };
  function lookupflag(ctx) {
    let f = 0; ctx.mfs = undefined;
    while (peek() !== ';') {
      const t = next();
      if (/^\d+$/.test(t)) f = +t;
      else if (FLAGS[t]) f |= FLAGS[t];
      else if (t === 'MarkAttachmentType' || t === 'UseMarkFilteringSet') { const cls = readClass(); if (t === 'UseMarkFilteringSet') { ctx.mfs = registerMFS(cls); } else { f |= registerMA(cls) << 8; } }
      else warnings.push('Features: unknown lookupflag “' + t + '”.');
    }
    next(); ctx.flag = f; ctx.cur = null;
  }
  const mfsList = []; const markAttachList = [];
  const registerMA = (cls) => { const key = cls.slice().sort().join(' '); let i = markAttachList.findIndex((x) => x.key === key); if (i < 0) { if (markAttachList.length >= 255) throw new Error('too many MarkAttachmentType classes'); markAttachList.push({ key, glyphs: cls }); i = markAttachList.length - 1; } return i + 1; };
  const registerMFS = (cls) => { const key = cls.slice().sort().join(' '); let i = mfsList.findIndex((x) => x.key === key); if (i < 0) { mfsList.push({ key, glyphs: cls }); i = mfsList.length - 1; } return i; };

  function statement(ctx) {
    const t = peek();
    if (t === ';') { next(); return; }
    if (t === 'sub' || t === 'substitute') { next(); return guard(() => subRule(ctx, false, false)); }
    if (t === 'delete' || t === 'del') { next(); return guard(() => { const seq = readSeq(false); expect(';'); if (seq.some((x) => x.marked)) contextual(ctx, 'GSUB', seq, [[]]); else plainSub(ctx, seq.map((x) => x.glyphs), [[]]); }); } /* Glyphen löschen wie „sub … by NULL“ */
    if (t === 'rsub' || t === 'reversesub') { next(); return subRule(ctx, false, true); }
    if (t === 'ignore') { next(); const k = next(); return guard(() => (k === 'sub' || k === 'substitute' ? subRule(ctx, true) : posRule(ctx, true))); }
    if (t === 'pos' || t === 'position') { next(); return guard(() => posRule(ctx, false)); }
    if (t === 'enum' || t === 'enumerate') { next(); next(); return guard(() => posRule(ctx, false, true)); }
    if (t === 'lookupflag') { next(); return lookupflag(ctx); }
    if (t === 'script') { next(); ctx.script = next(); ctx.lang = 'dflt'; ctx.moreLangs = []; expect(';'); ctx.cur = null; if (ctx.lookupName && ctx.feature) ctx.ownLang = true; else ctx.flag = 0; return; }
    if (t === 'language') {
      next(); let lang = next(); lang = lang === 'dflt' ? 'dflt' : (lang + '    ').slice(0, 4);
      /* mehrere Sprachen in einer Zeile (language AZE TRK;) wie in Glyphs */
      let excl = false; const more = []; while (peek() !== ';') { const o = next(); if (o === 'exclude_dflt' || o === 'excludeDFLT') excl = true; else if (o !== 'include_dflt' && o !== 'includeDFLT' && o !== 'required' && /^\w{2,4}$/.test(o)) more.push((o + '    ').slice(0, 4)); }
      next();
      ctx.lang = lang; ctx.moreLangs = more; ctx.cur = null; if (ctx.lookupName && ctx.feature) ctx.ownLang = true;
      // include_dflt: bisherige Standard-Lookups gelten auch für diese Sprache
      if (!excl) for (const lg of [lang].concat(more)) if (lg !== 'dflt') for (const f of feats.filter((x) => x.tag === ctx.feature && x.script === ctx.script && x.lang === 'dflt')) { const lang = lg;
        let g = feats.find((x) => x.tag === f.tag && x.script === ctx.script && x.lang === lang && x.table === f.table);
        if (!g) { g = { tag: f.tag, table: f.table, script: ctx.script, lang, lookups: [] }; feats.push(g); } f.lookups.forEach((r) => { if (!g.lookups.some((q) => q.idx === r.idx)) g.lookups.push(r); });
      }
      return;
    }
    /* Glyphs 4 „Standalone Lookups“: „standalone lookup x { … } x;“ in einem Feature – Reihenfolge bleibt, das Feature wendet es aber nicht selbst an */
    if (t === 'standalone' && peek(1) === 'lookup') { next(); if (!ctx.feature) return; const keep = ctx.feature; ctx.feature = null; try { statement(ctx); } finally { ctx.feature = keep; } return; }
    if (t === 'lookup') {
      next(); const name = next();
      if (peek() === ';') { next(); const refs = named[name]; if (!refs) { warnings.push('Features: unknown lookup “' + name + '”.'); if (opts.errors) opts.errors.push({ line: lineAt(p - 2), msg: 'Unknown lookup “' + name + '”' }); return; } if (ctx.feature) refs.forEach((r) => attach(ctx, r)); ctx.cur = null; return; }
      let ext = !!ctx.ext; while (peek() !== '{') { if (next() === 'useExtension') ext = true; }
      next();
      const sub = { ext, feature: ctx.feature, lookupName: name, flag: ctx.lookupName ? ctx.flag : 0, cur: null, script: ctx.script, lang: ctx.lang, moreLangs: ctx.moreLangs, created: [], targets: ctx.targets, mfs: undefined };
      // script/language im Lookup-Block (wie Glyphs' automatisches locl): das Lookup gilt dann nur für diese Sprache (wie feaLib)
      { const parentTargets = ctx.targets; sub.targets = () => (sub.ownLang ? [sub.lang].concat(sub.moreLangs || []).map((l) => [sub.script, l]) : parentTargets ? parentTargets() : []); }
      if (named[name]) warnings.push('Features: lookup “' + name + '” defined twice.');
      named[name] = [];
      block(sub, name);
      ctx.cur = null;
      return;
    }
    if (t === 'featureNames') {
      next(); expect('{');
      while (peek() !== '}') { const k = next(); if (k === 'name') { const parts = []; while (peek() !== ';') { const tk = toks[p++]; if (tk.str) parts.push(tk.s); } next(); if (parts.length && ctx.feature) ssNames[ctx.feature] = parts[parts.length - 1]; } else if (k !== ';') { while (peek() !== ';') next(); next(); } }
      expect('}'); expect(';'); return;
    }
    if (t === 'cvParameters') { /* Character Variants: Namen für Menü, Tooltip, Beispieltext, Parameter + Zeichen (FeatureParams) */
      next(); expect('{'); const C = { label: [], tooltip: [], sample: [], params: [], chars: [] };
      const nameBlock = () => { const out = []; expect('{'); while (peek() !== '}' && peek() !== undefined) { const k = next(); if (k === 'name') { const nums = []; while (peek() !== ';' && !toks[p].str) nums.push(next()); const txt = toks[p] && toks[p].str ? next() : ''; expect(';'); const n = nums.map((x) => (/^0x/i.test(x) ? parseInt(x, 16) : +x)); out.push({ text: unescName(txt), pid: n.length ? n[0] : 3, lid: n.length > 2 ? n[2] : 0x409 }); } else if (k !== ';') skipStatement(); } expect('}'); if (peek() === ';') next(); return out; };
      while (peek() !== '}' && peek() !== undefined) { const k = next(); if (k === ';') continue;
        if (k === 'FeatUILabelNameID') C.label = nameBlock(); else if (k === 'FeatUITooltipTextNameID') C.tooltip = nameBlock(); else if (k === 'SampleTextNameID') C.sample = nameBlock(); else if (k === 'ParamUILabelNameID') C.params.push(nameBlock());
        else if (k === 'Character') { const v = next(); C.chars.push(/^0x/i.test(v) ? parseInt(v, 16) : /^\d+$/.test(v) ? +v : v.codePointAt(0)); expect(';'); }
        else { warnings.push('Features: cvParameters “' + k + '” not understood.'); skipStatement(); } }
      expect('}'); if (peek() === ';') next(); if (ctx.feature) cvParams[ctx.feature] = C; return;
    }
    if (t === 'parameters' || t === 'sizemenuname' || t === 'feature') {
      if (t === 'feature' && ctx.feature === 'aalt') { next(); const f = next(); expect(';'); ctx.aaltFeatures = (ctx.aaltFeatures || []).concat(f); return; }
      warnings.push('Features: “' + t + '” is ignored.'); skipStatement(); return;
    }
    if (t && t.startsWith('@')) { classDef(); return; }
    if (t === 'markClass') { guard(markClassDef); return; }
    if (t === 'valueRecordDef' || t === 'anchorDef') { guard(namedDef); return; }
    if (t === 'subtable') { next(); expect(';'); return; }
    if (t === 'include') { doInclude(); return; }
    warnings.push('Features: statement “' + t + '” not understood.'); skipStatement();
  }
  const skipStatement = () => { let depth = 0; while (peek() !== undefined) { const t = next(); if (t === '{') depth++; else if (t === '}') { depth--; if (depth <= 0) { while (peek() !== ';' && peek() !== undefined) next(); next(); return; } } else if (t === ';' && depth === 0) return; } };
  const guard = (fn) => { try { fn(); } catch (e) { warnings.push('Feature code: ' + e.message + '.'); while (peek() !== ';' && peek() !== '}' && peek() !== undefined) next(); if (peek() === ';') next(); } };
  const markClasses = {}; const markClassGlyphs = new Set();
  function namedDef() {
    const k = next();
    if (k === 'anchorDef') { const x = +next(), y = +next(); while (peek() === 'contourpoint') { next(); next(); } const nm = next(); expect(';'); anchorDefs[nm] = [x, y]; return; }
    const v = valueRecord(); const nm = next(); expect(';'); valueDefs[nm] = v;
  }
  function markClassDef() {
    next(); const cls = readClass(); const a = anchorRec(); const nm = next(); expect(';');
    if (!nm || !nm.startsWith('@')) throw new Error('markClass without @name');
    if (!a) throw new Error('markClass needs an anchor');
    const mc = markClasses[nm] = markClasses[nm] || [];
    for (const g of cls) { if (!mc.some((x) => x[0] === g)) mc.push([g, a]); markClassGlyphs.add(g); }
    classes[nm] = mc.map((x) => x[0]);
  }
  // pos base/mark/ligature: <anchor> mark @K [<anchor> mark @K …] [ligComponent …]
  function markAttach(ctx, kind) {
    const cls = readClass(); const comps = [[]];
    while (peek() !== ';' && peek() !== undefined) {
      if (peek() === 'ligComponent') { next(); comps.push([]); continue; }
      const a = anchorRec();
      if (peek() === 'mark') { next(); const nm = next(); if (!markClasses[nm]) throw new Error('Unknown mark class ' + nm); comps[comps.length - 1].push([nm, a]); }
      else if (!a) { /* <anchor NULL> ohne mark: leere Komponente */ }
      else throw new Error('Expected “mark @class” after the anchor');
    }
    expect(';');
    const lk = useLookup(ctx, 'GPOS', kind);
    for (const g of cls) lk.rules.push({ g, comps: kind === 5 ? comps : [comps[0]] });
  }
  // ---- include(datei); – Inhalt an dieser Stelle einsetzen (Datei relativ zur Schriftdatei; Quelle: setIncludeProvider) ----
  let incCount = 0;
  function doInclude() {
    const at = p; next(); expect('('); let path = ''; while (peek() !== ')' && peek() !== undefined && peek() !== ';') path += next(); expect(')'); if (peek() === ';') next();
    path = path.trim(); const src = includeProvider ? includeProvider(path) : null; const ln = lineAt(at);
    if (src == null) { warnings.push('Features' + (ln ? ', line ' + ln : '') + ': include file “' + path + '” not found (it is looked up next to the font file).'); if (opts.errors) opts.errors.push({ line: ln, msg: 'include file “' + path + '” not found' }); return; }
    if (++incCount > 200) throw new Error('Too many include() statements (circular include?).');
    const o = toks[at] ? toks[at].o : 0; const sub = tokenize(String(src)).map((tk) => ({ ...tk, o })); toks.splice(p, 0, ...sub);
  }
  // ---- table TAG { … } TAG; ----
  function readTable() {
    const tg = next(); expect('{'); const T = (tables[tg] = tables[tg] || {});
    const num = (x) => (/^-?0x[0-9a-f]+$/i.test(x) ? parseInt(x, 16) : +x);
    while (peek() !== '}' && peek() !== undefined) {
      const k = next(); if (k === ';') continue;
      if (tg === 'GDEF' && k === 'GlyphClassDef') { const cl = []; for (let i = 0; i < 4; i++) { if (peek() === ',' || peek() === ';') cl.push(null); else cl.push(readClass()); if (peek() === ',') next(); } expect(';'); T.glyphClass = cl; continue; }
      if (tg === 'GDEF' && (k === 'LigatureCaretByPos' || k === 'LigatureCaretByIndex')) { const gs = readClass(); const v = []; while (peek() !== ';') v.push(num(next())); next(); if (k === 'LigatureCaretByPos') for (const g of gs) (T.carets = T.carets || {})[g] = v; else warnings.push('Feature code: LigatureCaretByIndex is not supported in GDEF, use LigatureCaretByPos.'); continue; }
      if (tg === 'name' && k === 'nameid') { const nums = []; while (peek() !== ';' && !toks[p].str) nums.push(num(next())); const txt = toks[p] && toks[p].str ? next() : ''; expect(';'); (T.names = T.names || []).push({ nid: nums[0], pid: nums.length > 1 ? nums[1] : 3, eid: nums.length > 2 ? nums[2] : 1, lid: nums.length > 3 ? nums[3] : 0x409, text: unescName(txt) }); continue; }
      const vals = []; while (peek() !== ';' && peek() !== undefined && peek() !== '}') { const tk = toks[p++]; vals.push(tk.str ? tk.s : tk.s); } if (peek() === ';') next();
      (T.fields = T.fields || {})[k] = vals;
    }
    expect('}'); const end = next(); if (end !== tg) warnings.push('Feature code: table ' + tg + ' closed with “' + end + '”.'); if (peek() === ';') next();
    if (!['GDEF', 'OS/2', 'hhea', 'vhea', 'head', 'name'].includes(tg)) warnings.push('Feature code: table ' + tg + ' is ignored (its values come from Font Info).');
  }
  const unescName = (t) => String(t).replace(/\\([0-9a-fA-F]{4}|[0-9a-fA-F]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  function classDef() { const name = next(); expect('='); const cls = readClass(); expect(';'); classes[name] = cls; }

  const allLangSys = () => (langsystems.length ? langsystems : [['DFLT', 'dflt'], ['latn', 'dflt']]);
  // Hauptschleife
  try {
    while (p < toks.length) {
      const t = peek();
      if (t === 'languagesystem') { next(); const s = next(), l = next(); expect(';'); langsystems.push([s, l === 'dflt' ? 'dflt' : (l + '    ').slice(0, 4)]); continue; }
      if (t && t.startsWith('@')) { classDef(); continue; }
      if (t === 'markClass') { guard(markClassDef); continue; }
      if (t === 'valueRecordDef' || t === 'anchorDef') { guard(namedDef); continue; }
      if (t === 'feature') {
        next(); const tag = next(); let fExt = false; if (peek() === 'useExtension') { next(); fExt = true; } expect('{');
        if (!/^[\x20-\x7e]{1,4}$/.test(String(tag))) { const msg = 'Feature tag “' + tag + '” must have at most four characters'; warnings.push('Features: ' + msg + '.'); if (opts.errors) opts.errors.push({ line: lineAt(p - 2), msg }); } /* OpenType: Tags haben vier Zeichen */
        featureTagsSeen.add(tag);
        const ctx = { feature: tag, flag: 0, cur: null, script: null, lang: 'dflt', created: [], ext: fExt };
        ctx.targets = () => (ctx.script ? [ctx.lang].concat(ctx.moreLangs || []).map((l) => [ctx.script, l]) : allLangSys());
        block(ctx, tag);
        if (ctx.aaltFeatures) aaltFrom.push(ctx.aaltFeatures);
        continue;
      }
      if (t === 'standalone') { next(); continue; } /* außerhalb eines Features wirkungslos (Handbuch) */
      if (t === 'anon' || t === 'anonymous') { next(); next(); let dep = 0; do { const x = next(); if (x === '{') dep++; else if (x === '}') dep--; if (x === undefined) break; } while (dep > 0); next(); if (peek() === ';') next(); continue; } /* AFDKO: anonyme Blöcke sind für andere Werkzeuge, der Compiler übergeht sie */
      if (t === 'lookup') {
        const ctx = { feature: null, flag: 0, cur: null, script: null, lang: 'dflt', created: [], targets: () => allLangSys() };
        statement(ctx); continue;
      }
      if (t === 'table') { next(); readTable(); continue; } /* AFDKO-Tabellenblöcke: GDEF, OS/2, hhea, vhea, head, name (BASE/STAT mit Hinweis) */
      if (t === 'include') { doInclude(); continue; }
      if (t === ';') { next(); continue; }
      warnings.push('Features: “' + t + '” outside a feature not understood.'); if (opts.errors) opts.errors.push({ line: lineAt(p), msg: '“' + t + '” outside a feature not understood' }); skipStatement();
    }
  } catch (e) { const ln = e.line || lineAt(Math.max(0, p - 1)); const msg = String(e.message).replace(/^(Zeile|Line) \d+: /, ''); warnings.push('Features' + (ln ? ', line ' + ln : '') + ': ' + msg + ' (rest skipped).'); if (opts.errors) opts.errors.push({ line: ln, msg }); }
  if (missing.size && opts.errors) for (const m of missing) { const k = toks.findIndex((t) => t.s === m); opts.errors.push({ line: lineAt(k), msg: 'Glyph “' + m + '” does not exist' }); }
  if (missing.size) warnings.push('Feature code: missing glyph(s): ' + [...missing].slice(0, 20).join(', ') + (missing.size > 20 ? ' …' : ''));
  return { L, feats, named, kernPairs, varVals, ssNames, cvParams, tables, mfsList, markAttachList, markClasses, markClassGlyphs, langsystems: allLangSys(), featureTags: [...featureTagsSeen], aaltFrom };
}

// Lookups (Regeln mit Glyphennamen) -> Binärtabellen
export function buildLayout(compiled, gidOf, extraGPOS /* [{feature, type, subtables}] */, warnings, opts = {}) {
  const out = {};
  for (const table of ['GSUB', 'GPOS']) {
    const lks = compiled.L[table];
    const index = new Map(lks.map((lk, i) => [lk, i]));
    const resolveRef = (r) => { if (r.lookup) return index.get(r.lookup); const refs = compiled.named[r.name]; if (!refs || !refs.length) { warnings.push('Features: unknown lookup “' + r.name + '”.'); return null; } const ok = refs.find((x) => x.table === table); return ok ? ok.idx : null; };
    const G = (n) => gidOf(n);
    const binLookups = lks.map((lk) => {
      const st = [];
      const k = lk.kind;
      if (table === 'GSUB') {
        if (k === 1) { const m = new Map(); for (const [a, b] of lk.rules) { const ga = G(a); if (!m.has(ga)) m.set(ga, G(b)); } if (m.size) st.push(gsubSingle(m)); }
        else if (k === 2 || k === 3) { const m = new Map(); for (const [a, b] of lk.rules) { const ga = G(a); if (!m.has(ga)) m.set(ga, b.map(G)); } if (m.size) st.push(gsubSeq(m, k)); }
        else if (k === 4) { const seen = new Set(), ligs = []; for (const [c, l] of lk.rules) { const key = c.join(' '); if (seen.has(key)) continue; seen.add(key); ligs.push([c.map(G), G(l)]); } if (ligs.length) st.push(gsubLigature(ligs)); }
        else if (k === 8) for (const r of lk.rules) { if (!r.subst) continue; const m = new Map(); r.input.forEach((g, i) => { const a = G(g); if (!m.has(a)) m.set(a, G(r.subst[i])); }); st.push(gsubReverse(r.back.map((x) => x.map(G)), m, r.ahead.map((x) => x.map(G)))); }
        else if (k === 6) for (const r of lk.rules) { if (r.input.some((x) => !x.length)) continue; st.push(chainFormat3(r.back.map((x) => x.map(G)), r.input.map((x) => x.map(G)), r.ahead.map((x) => x.map(G)), r.records.map(([i, ref]) => [i, resolveRef(ref)]).filter((x) => x[1] !== null))); }
      } else {
        if (k === 1) { const m = new Map(); for (const [a, v] of lk.rules) m.set(G(a), v); if (m.size) st.push(gposSingle(m)); }
        else if (k === 2) { const m = new Map(); for (const [a, b, v] of lk.rules) { const ga = G(a), gb = G(b); if (!m.has(ga)) m.set(ga, new Map()); if (!m.get(ga).has(gb)) m.get(ga).set(gb, v); } if (m.size) st.push(...gposPairs(m)); }
        else if (k === 3) { const m = new Map(); for (const [a, v] of lk.rules) m.set(G(a), v); if (m.size) st.push(gposCursive(m)); }
        else if (k === 8) for (const r of lk.rules) { if (r.input.some((x) => !x.length)) continue; st.push(chainFormat3(r.back.map((x) => x.map(G)), r.input.map((x) => x.map(G)), r.ahead.map((x) => x.map(G)), r.records.map(([i, ref]) => [i, resolveRef(ref)]).filter((x) => x[1] !== null))); }
        else if (k === 4 || k === 5 || k === 6) {
          // Mark-Klassen dieses Lookups in Reihenfolge des ersten Auftretens
          const order = []; for (const r of lk.rules) for (const c of r.comps) for (const [nm] of c) if (!order.includes(nm)) order.push(nm);
          const marks = new Map();
          order.forEach((nm, ci) => { for (const [g, a] of compiled.markClasses[nm] || []) { const gi = G(g); if (gi != null && gi >= 0 && !marks.has(gi)) marks.set(gi, [ci, a]); } });
          const bases = new Map();
          for (const r of lk.rules) { const gi = G(r.g); if (gi == null || gi < 0 || bases.has(gi)) continue; const rows = r.comps.map((c) => { const row = order.map(() => null); for (const [nm, a] of c) row[order.indexOf(nm)] = a; return row; }); bases.set(gi, k === 5 ? rows : rows[0]); }
          if (marks.size && bases.size) st.push(gposMarkAttach(k, marks, bases, order.length));
        }
      }
      return { type: k, flag: lk.flag, markFilterSet: lk.markFilterSet, subtables: st, ext: !!lk.ext };
    });
    const features = []; const langSys = new Map();
    const lsKey = (s, l) => s + '/' + l;
    for (const [s, l] of compiled.langsystems) langSys.set(lsKey(s, l), { script: s, lang: l, features: [] });
    const addFeature = (tag, lookupIdx, s, l, params) => {
      if (!langSys.has(lsKey(s, l))) langSys.set(lsKey(s, l), { script: s, lang: l, features: [] });
      const key = tag + '|' + lookupIdx.join(',');
      let fi = features.findIndex((f) => f.key === key);
      if (fi < 0) { features.push({ key, tag, lookups: lookupIdx, params }); fi = features.length - 1; }
      const ls = langSys.get(lsKey(s, l)); if (!ls.features.includes(fi)) ls.features.push(fi);
    };
    for (const f of compiled.feats.filter((x) => x.table === table)) {
      const idx = f.lookups.map((r) => r.idx).filter((i) => binLookups[i] && binLookups[i].subtables.length);
      if (idx.length) addFeature(f.tag, idx, f.script, f.lang, table === 'GSUB' && compiled.ssParams && compiled.ssParams[f.tag]);
    }
    // automatisch erzeugte GPOS-Lookups (Kerning, Anker) an alle Sprachsysteme hängen
    if (table === 'GPOS' && extraGPOS) {
      const base = binLookups.length;
      extraGPOS.forEach((x, i) => binLookups.push({ type: x.type, flag: x.flag || 0, subtables: x.subtables, ext: !!x.ext }));
      const byTag = {};
      extraGPOS.forEach((x, i) => { (byTag[x.feature] = byTag[x.feature] || []).push(base + i); });
      for (const tag in byTag) for (const [s, l] of compiled.langsystems) {
        // falls der Nutzer dasselbe Feature schon hat: zusammenführen
        const ls = langSys.get(lsKey(s, l)); const ex = ls && ls.features.find((fi) => features[fi].tag === tag);
        if (ex !== undefined) { const merged = features[ex].lookups.concat(byTag[tag]); addFeature(tag, merged, s, l); ls.features = ls.features.filter((fi) => fi !== ex); }
        else addFeature(tag, byTag[tag], s, l);
      }
    }
    /* Optical Size: Feature „size“ ohne Lookups, nur mit FeatureParams, in allen Sprachsystemen */
    if (table === 'GPOS' && compiled.sizeParams) { if (!langSys.size) langSys.set(lsKey('DFLT', 'dflt'), { script: 'DFLT', lang: 'dflt', features: [] }); for (const ls of [...langSys.values()]) addFeature('size', [], ls.script, ls.lang, compiled.sizeParams); }
    // Feature-Variationen (Bracket-Ebenen): leeres „rvrn“ in allen Sprachsystemen, je Bereich ein Ersatz mit Einzel-Ersetzung
    let fvars = null;
    if (table === 'GSUB' && opts.featureVariations && opts.featureVariations.length) {
      if (!langSys.size) langSys.set(lsKey('DFLT', 'dflt'), { script: 'DFLT', lang: 'dflt', features: [] });
      /* Ziel-Feature je Eintrag: „rvrn“ oder Parameter „Feature for Feature Variations“ (z. B. ss01). Gibt es das Feature schon,
         behält der Ersatz dessen Lookups und hängt die Umschaltung an. */
      const tagsFV = [...new Set(opts.featureVariations.map((r) => r.tag || 'rvrn'))];
      for (const t of tagsFV) if (!features.some((f) => f.tag === t)) for (const ls of langSys.values()) addFeature(t, [], ls.script, ls.lang);
      fvars = opts.featureVariations.map((r) => {
        const m = new Map(); for (const [a, b] of r.subs) { const ga = G(a), gb = G(b); if (ga != null && gb != null && ga >= 0 && gb >= 0) m.set(ga, gb); }
        binLookups.push({ type: 1, flag: 0, subtables: m.size ? [gsubSingle(m)] : [] }); const li = binLookups.length - 1; const t = r.tag || 'rvrn';
        return { conds: r.conds, subs: features.map((f, fi) => [f, fi]).filter(([f]) => f.tag === t).map(([f, fi]) => ({ featureIndex: fi, lookups: [...new Set([...f.lookups, li])].sort((x, y) => x - y) })) };
      });
    }
    // Lookup-Indizes je Feature sortiert (OpenType wendet sie in Lookup-Reihenfolge an)
    for (const f of features) f.lookups = [...new Set(f.lookups)].sort((a, b) => a - b);
    const used = binLookups.filter((l) => l.subtables.length).length;
    if (!used && !(table === 'GPOS' && compiled.sizeParams)) continue;
    // leere Lookups behalten (Indizes bleiben gültig), aber gültig machen: Lookup ohne Untertabellen ist erlaubt
    out[table] = writeLayoutTable(binLookups, features, [...langSys.values()].filter((l) => l.features.length || true), fvars, table === 'GPOS');
    out[table + 'features'] = [...new Set(features.map((f) => f.tag))];
  }
  return out;
}
