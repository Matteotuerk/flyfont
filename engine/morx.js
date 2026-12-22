// Ductus – AAT-„morx“-Tabelle aus einem Präfix namens „morx“ (MIF-Schreibweise, wie in Glyphs „Export morx Table“).
// Glyphs ruft dafür Apples ftxenhancer auf (nur macOS); Ductus übersetzt selbst und kann unter Windows exportieren.
// MIF-Typen: Noncontextual, Contextual, Insertion, Rearrangement (Zustandstabellen wie in Apples Font Tool Suite)
// und LigatureList (Ductus baut daraus die Ligatur-Zustandsmaschine).
import { hasPrefix } from './exportparams.js';

const prefixRe = /(^|\n)# Prefix: morx[ \t]*\n([\s\S]*?)(?=\n# Prefix: |\n[ \t]*@[\w.\-]+\s*=|\n[ \t]*feature\s|$)/;
/* Präfix „morx“ aus dem Feature-Code lösen (er ist kein OpenType-Code) */
export function extractMorx(project) {
  const code = String(project.features || ''); if (!hasPrefix(code, 'morx')) return null;
  const m = prefixRe.exec(code); project.features = code.replace(prefixRe, '$1');
  return m ? m[2] : '';
}
const yes = (v) => /^(yes|y|true|1)$/i.test(String(v || '').trim());
const HEAD = new Set(['type', 'name', 'namecode', 'setting', 'settingcode', 'default', 'orientation', 'forward', 'exclusive']);

/* MIF lesen: Kopf je Regel, danach der Rumpf je nach Typ */
export function parseMIF(text) {
  const subs = []; let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/\/\/.*$/, ''); if (!line.trim() || /^[\s\-]+$/.test(line)) continue;
    const ind = /^\s/.test(line); const tok = line.trim().split(/\s+/); const key = tok[0].toLowerCase();
    if (!ind && key === 'type') { cur = { type: tok.slice(1).join('').toLowerCase(), name: '', nameCode: 0, setting: '', settingCode: 0, def: true, orient: 'HV', forward: true, exclusive: false, body: [] }; subs.push(cur); continue; }
    if (!cur) continue;
    if (!ind && HEAD.has(key) && !cur.body.length) { const v = tok.slice(1).join(' '); if (key === 'name') cur.name = v; else if (key === 'namecode') cur.nameCode = +v || 0; else if (key === 'setting') cur.setting = v; else if (key === 'settingcode') cur.settingCode = +v || 0; else if (key === 'default') cur.def = yes(v); else if (key === 'orientation') cur.orient = v.toUpperCase(); else if (key === 'forward') cur.forward = yes(v); else if (key === 'exclusive') cur.exclusive = yes(v); continue; }
    cur.body.push({ ind, tok });
  }
  return subs;
}
/* Rumpf einer Zustands-Regel: Klassen, Zustände, Aktionen, Tabellen */
function parseStateBody(body) {
  const classes = [], states = [], actions = [], tables = {}; let cols = null, acols = null, mode = 'class', tab = null;
  for (const { ind, tok } of body) {
    if (mode === 'class' && tok.some((t) => /^EOT$/i.test(t)) && tok.some((t) => /^OOB$/i.test(t))) { cols = tok; mode = 'state'; continue; }
    if (mode === 'state' && tok.some((t) => /^goto$/i.test(t))) { acols = tok.map((t) => t.toLowerCase()); mode = 'action'; continue; }
    if (mode === 'class') { if (tok[0] === '+' && classes.length) classes[classes.length - 1].glyphs.push(...tok.slice(1)); else classes.push({ name: tok[0], glyphs: tok.slice(1) }); continue; }
    if (mode === 'state') { states.push({ name: tok[0], cells: tok.slice(1).map(Number) }); continue; }
    if (mode === 'action' && /^\d+$/.test(tok[0])) { const o = {}; acols.forEach((c, i) => { o[c] = tok[i + 1]; }); actions[+tok[0]] = o; continue; }
    mode = 'tab';
    if (!ind) { tab = tables[tok[0]] = { pairs: [], keys: {} }; if (tok.length > 1) tab.pairs.push(tok.slice(1)); continue; }
    if (tab) { tab.pairs.push(tok); tab.keys[tok[0].toLowerCase()] = tok.slice(1); }
  }
  return { classes, states, actions, tables, cols };
}

const u16 = (a, v) => a.push((v >> 8) & 255, v & 255); const u32 = (a, v) => a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
const put32 = (a, at, v) => { a[at] = (v >>> 24) & 255; a[at + 1] = (v >>> 16) & 255; a[at + 2] = (v >>> 8) & 255; a[at + 3] = v & 255; };
/* AAT-Lookup Format 6 (einzelne Einträge, binäre Suche, Endmarke 0xFFFF) */
function lookup6(pairs) {
  const m = new Map(); for (const [g, v] of pairs) if (!m.has(g)) m.set(g, v);
  const ents = [...m].sort((a, b) => a[0] - b[0]); const n = ents.length + 1;
  let es = 0; while (1 << (es + 1) <= n) es++; const sr = (1 << es) * 4;
  const a = []; u16(a, 6); u16(a, 4); u16(a, n); u16(a, sr); u16(a, es); u16(a, n * 4 - sr);
  for (const [g, v] of ents) { u16(a, g); u16(a, v); } u16(a, 0xffff); u16(a, 0xffff); return a;
}
const pad4 = (a) => { while (a.length % 4) a.push(0); };

/* Erweiterte Zustandstabelle (STXHeader): Klassen-Lookup, Zustände (uint16), Einträge; extraParts = weitere Kopf-Offsets */
function stx(nClasses, classPairs, stateRows, entryBytes, extraParts) {
  const head = 16 + extraParts.length * 4; const out = new Array(head).fill(0);
  put32(out, 0, nClasses);
  const cls = lookup6(classPairs); put32(out, 4, out.length); out.push(...cls); pad4(out);
  put32(out, 8, out.length); for (const r of stateRows) for (const v of r) u16(out, v); pad4(out);
  put32(out, 12, out.length); out.push(...entryBytes); pad4(out);
  extraParts.forEach((p, i) => { put32(out, 16 + i * 4, out.length); out.push(...p); pad4(out); });
  return out;
}
const VERBS = ['none', 'Ax=>xA', 'xD=>Dx', 'AxD=>DxA', 'ABx=>xAB', 'ABx=>xBA', 'xCD=>CDx', 'xCD=>DCx', 'AxCD=>CDxA', 'AxCD=>DCxA', 'ABxD=>DxAB', 'ABxD=>DxBA', 'ABxCD=>CDxAB', 'ABxCD=>CDxBA', 'ABxCD=>DCxAB', 'ABxCD=>DCxBA'].map((v) => v.toLowerCase());

/* Contextual / Insertion / Rearrangement aus Klassen, Zustandsmatrix und Aktionsliste */
function compileState(s, gidOf, warnings, kind) {
  const B = parseStateBody(s.body); const where = 'morx “' + (s.name || s.type) + '”: ';
  const fixed = ['eot', 'oob', 'del', 'eol']; const classIdx = new Map(B.classes.map((c, i) => [c.name, 4 + i]));
  const classPairs = []; for (const c of B.classes) for (const g of c.glyphs) { const id = gidOf(g); if (id < 0) warnings.push(where + 'glyph “' + g + '” does not exist.'); else classPairs.push([id, classIdx.get(c.name)]); }
  const nClasses = 4 + B.classes.length;
  const colOf = (B.cols || ['EOT', 'OOB', 'DEL', 'EOL'].concat(B.classes.map((c) => c.name))).map((n) => { const f = fixed.indexOf(n.toLowerCase()); return f >= 0 ? f : classIdx.has(n) ? classIdx.get(n) : -1; });
  const sNames = B.states.map((x) => x.name); const sIdx = (n) => { const i = sNames.findIndex((x) => x.toLowerCase() === String(n || '').toLowerCase()); if (i < 0) { warnings.push(where + 'state “' + n + '” is not defined.'); return 0; } return i; };
  if (sNames.length < 2 || !/^starttext$/i.test(sNames[0]) || !/^startline$/i.test(sNames[1])) warnings.push(where + 'the first two states should be StartText and StartLine.');
  const rows = B.states.map((st) => { const r = new Array(nClasses).fill(0); colOf.forEach((ci, k) => { if (ci >= 0 && st.cells[k] > 0) r[ci] = st.cells[k] - 1; }); return r; });
  const nAct = Math.max(1, B.actions.length - 1); const ent = []; const tabNames = Object.keys(B.tables);
  const tabIdx = (n) => { if (!n || /^none$/i.test(n)) return 0xffff; const i = tabNames.indexOf(n); if (i < 0) { warnings.push(where + 'table “' + n + '” is not defined.'); return 0xffff; } return i; };
  const A = (a, ...names) => { for (const n of names) { const k = Object.keys(a).find((x) => x.replace(/[?\s]/g, '') === n); if (k) return a[k]; } return undefined; };
  const insGlyphs = [];
  for (let i = 1; i <= nAct; i++) {
    const a = B.actions[i] || { goto: 'StartText' }; let flags = 0;
    const adv = A(a, 'advance'); if (adv != null && !yes(adv)) flags |= 0x4000;
    u16(ent, sIdx(A(a, 'goto')));
    if (kind === 'contextual') { if (yes(A(a, 'mark'))) flags |= 0x8000; u16(ent, flags); u16(ent, tabIdx(A(a, 'substmark'))); u16(ent, tabIdx(A(a, 'substcurrent'))); }
    else if (kind === 'rearrangement') { if (yes(A(a, 'markfirst', 'mark'))) flags |= 0x8000; if (yes(A(a, 'marklast'))) flags |= 0x2000; const vb = String(A(a, 'verb') || 'none').replace(/\s/g, '').toLowerCase(); const vi = VERBS.indexOf(vb); if (vi < 0) warnings.push(where + 'unknown verb “' + A(a, 'verb') + '”.'); else flags |= vi; u16(ent, flags); }
    else { if (yes(A(a, 'mark'))) flags |= 0x8000;
      const ins = (n, cur) => { if (!n || /^none$/i.test(n)) return 0xffff; const t = B.tables[n]; if (!t) { warnings.push(where + 'insertion “' + n + '” is not defined.'); return 0xffff; }
        const gl = (t.keys.glyphs || []).map(gidOf).filter((x) => x >= 0); const at = insGlyphs.length; insGlyphs.push(...gl); const cnt = Math.min(31, gl.length); const kas = yes((t.keys.iskashidalike || [])[0]), bef = yes((t.keys.insertbefore || [])[0]);
        if (cur) { flags |= cnt << 5; if (kas) flags |= 0x2000; if (bef) flags |= 0x0800; } else { flags |= cnt; if (kas) flags |= 0x1000; if (bef) flags |= 0x0400; } return at; };
      const ci = ins(A(a, 'insertcurrent'), true), mi = ins(A(a, 'insertmark'), false); u16(ent, flags); u16(ent, ci); u16(ent, mi); }
  }
  const extra = [];
  if (kind === 'contextual') { const offs = [], parts = []; let at = tabNames.length * 4;
    for (const n of tabNames) { const prs = []; for (const p of B.tables[n].pairs) { if (p.length < 2) continue; const x = gidOf(p[0]), y = gidOf(p[1]); if (x < 0 || y < 0) { warnings.push(where + 'glyph “' + (x < 0 ? p[0] : p[1]) + '” does not exist.'); continue; } prs.push([x, y]); } const lk = lookup6(prs); pad4(lk); offs.push(at); parts.push(lk); at += lk.length; }
    const t = []; for (const o of offs) u32(t, o); for (const p of parts) t.push(...p); extra.push(t); }
  if (kind === 'insertion') { const t = []; for (const g of insGlyphs) u16(t, g); extra.push(t); }
  return stx(nClasses, classPairs, rows, ent, extra);
}

/* LigatureList → Ligatur-Zustandsmaschine (Präfixbaum über die Bestandteile) */
function compileLigList(s, gidOf, warnings) {
  const where = 'morx “' + (s.name || s.type) + '”: '; const ligs = [];
  for (const { tok } of s.body) { if (/^list$/i.test(tok[0]) && tok.length === 1) continue; if (tok.length < 3) continue; const lg = gidOf(tok[0]); const comps = tok.slice(1).map(gidOf); if (lg < 0 || comps.some((c) => c < 0)) { warnings.push(where + 'glyph missing in “' + tok.join(' ') + '”.'); continue; } ligs.push({ lg, comps }); }
  if (!ligs.length) return null;
  const compGlyphs = [...new Set(ligs.flatMap((l) => l.comps))]; const cls = compGlyphs.map((g, i) => [g, 4 + i]); const nClasses = 4 + compGlyphs.length;
  const nodes = [{ kids: new Map(), lig: -1 }];
  ligs.forEach((l, li) => { let n = 0; for (const c of l.comps) { const k = nodes[n].kids; if (!k.has(c)) { k.set(c, nodes.length); nodes.push({ kids: new Map(), lig: -1 }); } n = k.get(c); } if (nodes[n].lig < 0) nodes[n].lig = li; });
  /* Aktionen: je Bestandteil ein eigener Platz in der Bestandteil-Tabelle; der erste trägt die Ligatur-Nummer */
  const actions = [], comp = [], ligTab = []; const actOf = new Map();
  const ligAction = (li) => { if (actOf.has(li)) return actOf.get(li); const l = ligs[li]; const start = actions.length; ligTab.push(l.lg); const idx = ligTab.length - 1;
    for (let k = l.comps.length - 1; k >= 0; k--) { const slot = comp.length; comp.push(k === 0 ? idx : 0); let v = (slot - l.comps[k]) & 0x3fffffff; if (k === 0) v |= 0xc0000000; actions.push(v >>> 0); }
    actOf.set(li, start); return start; };
  const stOf = (n) => (n === 0 ? 0 : n + 1); const nStates = nodes.length + 1;
  const entries = [], entryKey = new Map(); const E = (ns, flags, ai) => { const k = ns + ',' + flags + ',' + ai; if (!entryKey.has(k)) { entryKey.set(k, entries.length); entries.push([ns, flags, ai]); } return entryKey.get(k); };
  E(0, 0, 0);
  const rows = [];
  for (let st = 0; st < nStates; st++) {
    const n = st <= 1 ? 0 : st - 1; const node = nodes[n]; const row = new Array(nClasses).fill(0); const finish = n !== 0 && node.lig >= 0;
    for (let c = 0; c < nClasses; c++) {
      if (c === 2) { row[c] = E(st, 0, 0); continue; } /* DEL: Zustand behalten */
      const nx = c >= 4 ? node.kids.get(compGlyphs[c - 4]) : undefined;
      if (nx != null) { const t = nodes[nx]; row[c] = t.lig >= 0 && !t.kids.size ? E(0, 0x8000 | 0x2000, ligAction(t.lig)) : E(stOf(nx), 0x8000, 0); continue; }
      if (finish) { row[c] = E(0, 0x4000 | 0x2000, ligAction(node.lig)); continue; } /* Ligatur bilden, Zeichen neu lesen */
      row[c] = n !== 0 ? E(0, 0x4000, 0) : 0; /* kein Treffer: vom Start neu lesen */
    }
    rows.push(row);
  }
  const ent = []; for (const [ns, fl, ai] of entries) { u16(ent, ns); u16(ent, fl); u16(ent, ai); }
  const pa = []; for (const v of actions) u32(pa, v); const pc = []; for (const v of comp) u16(pc, v); const pl = []; for (const v of ligTab) u16(pl, v);
  return stx(nClasses, cls, rows, ent, [pa, pc, pl]);
}

/* gid: Name → Glyphen-Nummer (−1 = fehlt); Zahlen gelten als Glyphen-Nummer (wie in MIF) */
export function buildMorx(mif, gid, warnings = []) {
  const gidOf = (n) => (/^\d+$/.test(n) ? +n : n === 'DEL' ? 0xffff : gid(n));
  const TYPE = { rearrangement: 0, contextual: 1, ligaturelist: 2, noncontextual: 4, insertion: 5 };
  const feats = []; let defFlags = 0; const bodies = [];
  for (const s of parseMIF(mif)) {
    if (s.type === 'ligature') { warnings.push('morx: “Ligature” state tables are not supported; please write the ligatures as “LigatureList”.'); continue; }
    if (TYPE[s.type] == null) { warnings.push('morx: unknown subtable type “' + s.type + '”.'); continue; }
    let body = null;
    if (s.type === 'noncontextual') { const pairs = []; for (const { tok } of s.body) { if (tok.length !== 2) continue; const x = gidOf(tok[0]), y = gidOf(tok[1]); if (x < 0 || y < 0) { warnings.push('morx: glyph “' + (x < 0 ? tok[0] : tok[1]) + '” does not exist.'); continue; } pairs.push([x, y]); } body = lookup6(pairs); }
    else if (s.type === 'ligaturelist') body = compileLigList(s, gidOf, warnings);
    else body = compileState(s, gidOf, warnings, s.type);
    if (!body) continue; pad4(body);
    const i = bodies.length; if (i >= 32) { warnings.push('morx: more than 32 subtables, the rest is left out.'); break; }
    const bit = 2 ** i; if (s.def) defFlags |= bit;
    const cov = (s.orient === 'V' ? 0x80000000 : s.orient === 'HV' ? 0x20000000 : 0) | (s.forward ? 0 : 0x40000000) | TYPE[s.type];
    const h = []; u32(h, 12 + body.length); u32(h, cov >>> 0); u32(h, bit); bodies.push(h.concat(body));
    feats.push([s.nameCode, s.settingCode, bit, ~bit >>> 0]); if (!s.exclusive && s.settingCode % 2 === 0) feats.push([s.nameCode, s.settingCode + 1, 0, ~bit >>> 0]); /* nicht-exklusiv: gerade = an, ungerade = aus */
  }
  if (!bodies.length) return null;
  /* Regeln mit gleichem Namen/Einstellung teilen sich einen Feature-Eintrag */
  const merged = new Map(); for (const f of feats) { const k = f[0] + ':' + f[1]; const o = merged.get(k); if (o) { o[2] = (o[2] | f[2]) >>> 0; o[3] = (o[3] & f[3]) >>> 0; } else merged.set(k, f.slice()); }
  const uniq = [[0, 1, 0, 0], ...[...merged.values()].filter((f) => !(f[0] === 0 && f[1] === 1))].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const sublen = bodies.reduce((t, b) => t + b.length, 0); const chainLen = 16 + uniq.length * 12 + sublen;
  const out = []; u16(out, 2); u16(out, 0); u32(out, 1);
  u32(out, defFlags >>> 0); u32(out, chainLen); u32(out, uniq.length); u32(out, bodies.length);
  for (const f of uniq) { u16(out, f[0]); u16(out, f[1]); u32(out, f[2] >>> 0); u32(out, f[3] >>> 0); }
  for (const b of bodies) out.push(...b);
  return new Uint8Array(out);
}
