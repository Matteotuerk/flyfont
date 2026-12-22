// Ductus – Custom Parameters, die beim Export wirken (Schriftinfo › Font › Custom Parameters)
import { nameRecordsOf, LANGS } from './propnames.js';
// Vor dem Bauen: Glyphen weglassen/behalten/tauschen. Nach dem Bauen: name- und OS/2-Einträge setzen.
import { readTables, writeTables } from './fontbuilder.js';

// Wert eines (aktiven) Custom Parameters der Schrift
export function cpValue(project, name) {
  const x = (project.customParams || []).find((c) => c && c.name === name && !c.disabled);
  return x ? x.value : undefined;
}
const listOf = (v) => (v == null ? [] : Array.isArray(v) ? v.map(String) : String(v).split(/[\s,]+/)).map((s) => s.trim()).filter(Boolean);
const wild = (t) => (t.includes('*') ? new RegExp('^' + t.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$') : null);
export function matchAny(name, pats) { return pats.some((t) => { const re = wild(t); return re ? re.test(name) : t === name; }); }

// Instanz für den Export: Schrift-Parameter „Remove Glyphs“, „Keep Glyphs“ und „Rename Glyphs“ zur Instanz dazunehmen
export function effectiveInstance(project, inst, glyphNames) {
  const remove = listOf(cpValue(project, 'Remove Glyphs'));
  const keep = listOf(cpValue(project, 'Keep Glyphs')); const force = listOf(cpValue(project, 'Export Glyphs')); /* Export Glyphs: zusätzlich, nicht „nur diese“ */
  const rename = listOf(cpValue(project, 'Rename Glyphs')).filter((x) => x.includes('='));
  if (!remove.length && !keep.length && !rename.length && !force.length) return inst;
  const out = Object.assign({}, inst || { name: project.styleName || 'Regular', loc: project.masters && project.masters[0] ? project.masters[0].loc : 400, weightClass: 400 });
  let rm = listOf(out.removeGlyphs).concat(remove);
  // Keep Glyphs: alles andere fällt weg (.notdef und space bleiben immer)
  if (keep.length) for (const n of glyphNames) if (!matchAny(n, keep) && n !== '.notdef' && n !== 'space' && !rm.includes(n)) rm.push(n);
  if (rm.length) out.removeGlyphs = [...new Set(rm)].join(' ');
  if (force.length) out.exportGlyphs = force.join(' ');
  if (rename.length) out.renameGlyphs = listOf(out.renameGlyphs).concat(rename).join(' ');
  return out;
}

// ---- Instanz-Parameter (Schriftinfo › Exports › Custom Parameters) ----
// Aktive Parameter einer Instanz gehen beim Export vor die gleichnamigen der Schrift.
const reEsc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const splitTagCode = (v) => { const s = String(v ?? ''); const i = s.indexOf(';'); return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).replace(/^\s*\n/, '').trim()]; };
const allOf = (list, name) => (list || []).filter((c) => c && c.name === name && !c.disabled).map((c) => c.value);
export function removeFeatureBlocks(code, tag) { return String(code).replace(new RegExp('(^|\\n)[ \\t]*feature\\s+' + reEsc(tag) + '\\s*\\{[\\s\\S]*?\\}\\s*' + reEsc(tag) + '\\s*;[ \\t]*', 'g'), '$1'); }
export function removeClassDef(code, name) { return String(code).replace(new RegExp('(^|\\n)[ \\t]*@' + reEsc(name.replace(/^@/, '')) + '\\s*=\\s*\\[[^\\]]*\\]\\s*;[ \\t]*', 'g'), '$1'); }
/* Benannte Präfixe stehen im Code als „# Prefix: Name“ bis zum nächsten Präfix, zur nächsten Klasse oder zum nächsten Feature */
const prefixRe = (name) => new RegExp('(^|\\n)# Prefix: ' + reEsc(String(name).trim()) + '[ \\t]*\\n[\\s\\S]*?(?=\\n# Prefix: |\\n[ \\t]*@[\\w.\\-]+\\s*=|\\n[ \\t]*feature\\s|$)');
export const hasPrefix = (code, name) => prefixRe(name).test(String(code));
export function removePrefix(code, name, by = '') { return String(code).replace(prefixRe(name), (m, pre) => pre + by); }
export const FEA_PARAMS = new Set(['Add Feature', 'Replace Feature', 'Remove Features', 'Add Class', 'Replace Class', 'Remove Classes', 'Add Prefix', 'Replace Prefix', 'Remove Prefixes']);
export function instanceProject(project, inst) {
  const own0 = ((inst && inst.customParams) || []).filter((c) => c && c.name && !c.disabled).concat(((inst && inst.props) || []).filter((q) => q && q.key && q.key !== 'familyNames').map((q) => ({ name: q.key, value: q.values !== undefined ? q.values : q.value }))); /* Instanz-Eigenschaften (styleNames …) wie Parameter */
  /* Handbuch: Add/Replace/Remove Feature, Class, Prefix gelten auch als Schrift-Parameter (vor denen der Instanz) */
  const fontFea = (project.customParams || []).filter((c) => c && !c.disabled && FEA_PARAMS.has(c.name));
  if (!own0.length && !fontFea.length) return project;
  const own = fontFea.concat(own0);
  const pj = Object.assign({}, project, { customParams: own0.concat(project.customParams || []) });
  let fea = String(project.features || ''); const rmTags = [];
  for (const v of allOf(own, 'Remove Features')) for (const t of listOf(v)) { fea = removeFeatureBlocks(fea, t); rmTags.push(t); }
  for (const v of allOf(own, 'Replace Feature')) { const [t, c] = splitTagCode(v); if (!t) continue; fea = removeFeatureBlocks(fea, t) + '\n\nfeature ' + t + ' {\n' + c + '\n} ' + t + ';\n'; }
  for (const v of allOf(own, 'Add Feature')) { const [t, c] = splitTagCode(v); if (t) fea += '\n\nfeature ' + t + ' {\n' + c + '\n} ' + t + ';\n'; }
  for (const v of allOf(own, 'Remove Classes')) for (const n of listOf(v)) fea = removeClassDef(fea, n);
  const cls = [];
  for (const v of allOf(own, 'Replace Class')) { const [n, c] = splitTagCode(v); if (!n) continue; const nn = n.replace(/^@/, ''); fea = removeClassDef(fea, nn); cls.push('@' + nn + ' = [' + c + '];'); }
  for (const v of allOf(own, 'Add Class')) { const [n, c] = splitTagCode(v); if (n) cls.push('@' + n.replace(/^@/, '') + ' = [' + c + '];'); }
  for (const v of allOf(own, 'Remove Prefixes')) for (const n of listOf(v)) fea = removePrefix(fea, n);
  const pre = [];
  for (const v of allOf(own, 'Replace Prefix')) { const [n, c] = splitTagCode(v); if (n && hasPrefix(fea, n)) fea = removePrefix(fea, n, '# Prefix: ' + n + '\n' + c + '\n'); else if (c) pre.push(c); }
  for (const v of allOf(own, 'Add Prefix')) { const [, c] = splitTagCode(v); if (c) pre.push(c); }
  if (pre.length || cls.length) fea = pre.concat(cls).join('\n') + '\n\n' + fea;
  { /* Disable Masters (Instanz): genannte Master tragen nicht zur Interpolation bei */ const dis = allOf(own0, 'Disable Masters').flatMap((v) => String(v).split(/\s*[,;\n]\s*/)).map((x) => x.trim()).filter(Boolean);
    if (dis.length && (project.masters || []).length > 1) { const ms = project.masters.filter((m) => !dis.includes(m.name)); if (ms.length) pj.masters = ms; } }
  { /* Autohint (Instanz, Handbuch F10): erzwingt Autohinting für diese Instanz, gleich was im Export-Fenster steht (aus = keine automatischen Stämme) */ const ah = allOf(own0, 'Autohint'); if (ah.length) { const v = ah[ah.length - 1]; const on = !(v === false || v === 0 || v === '0'); if (on) { pj.psHinting = true; pj.psStemHints = true; } else pj.psStemHints = false; } }
  pj.features = fea; if (rmTags.length) pj.removeFeatures = (project.removeFeatures || []).concat(rmTags);
  // Reencode Glyphs: "name=XXXX" (mehrere Werte mit Komma). Wer den Wert vorher hatte, verliert ihn.
  const re = allOf(own, 'Reencode Glyphs').flatMap((v) => listOf(v)).filter((x) => x.includes('='));
  if (re.length) {
    const gs = {}; for (const n in project.glyphSettings || {}) gs[n] = Object.assign({}, project.glyphSettings[n]); pj.glyphSettings = gs;
    for (const r of re) { const [n, u] = r.split('='); const us = u.split(/[;|]/).map((x) => x.replace(/^(U\+|uni|0x)/i, '').toUpperCase()).filter(Boolean);
      for (const k in gs) if (k !== n && gs[k].unicode) { const left = String(gs[k].unicode).split(/[ ,]+/).filter((x) => !us.includes(x.replace(/^U\+/i, '').toUpperCase())); gs[k].unicode = left.join(','); if (!left.length) gs[k].unicode = ''; }
      gs[n] = Object.assign(gs[n] || {}, { unicode: us.join(',') }); }
  }
  return pj;
}
// Dateiname, Ordner und Formate einer Instanz aus ihren Parametern
export function instanceOutput(inst) {
  const own = ((inst && inst.customParams) || []).filter((c) => c && c.name && !c.disabled); const P = (n) => { const x = own.find((c) => c.name === n); return x ? x.value : undefined; };
  const fileName = P('fileName'); const folder = P('Export Folder'); const tt = P('Save as TrueType'); const web = P('Webfont Formats');
  return { fileName: fileName ? String(fileName).replace(/\.(otf|ttf|woff2?)$/i, '') : null, folder: folder ? String(folder).replace(/^[\\/]+|[\\/]+$/g, '') : null, trueType: tt != null ? !!+tt || tt === true : null, webFormats: web != null ? listOf(web).map((x) => x.toUpperCase()) : null };
}

// ---- name-Tabelle lesen und schreiben ----
export function readName(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); const count = dv.getUint16(2), strOff = dv.getUint16(4); const recs = [];
  for (let i = 0; i < count; i++) { const o = 6 + i * 12; const len = dv.getUint16(o + 8), off = dv.getUint16(o + 10); recs.push({ pid: dv.getUint16(o), eid: dv.getUint16(o + 2), lid: dv.getUint16(o + 4), nid: dv.getUint16(o + 6), bytes: u8.slice(strOff + off, strOff + off + len) }); }
  return recs;
}
function utf16(s) { const b = []; for (const ch of String(s)) { const c = ch.codePointAt(0); if (c > 0xffff) { const v = c - 0x10000; const hi = 0xd800 + (v >> 10), lo = 0xdc00 + (v & 1023); b.push(hi >> 8, hi & 255, lo >> 8, lo & 255); } else b.push(c >> 8, c & 255); } return new Uint8Array(b); }
function macRoman(s) { return new Uint8Array([...String(s)].map((c) => { const x = c.charCodeAt(0); return x < 128 ? x : 63; })); }
export function decodeName(r) { if (r.pid === 3 || r.pid === 0) { let s = ''; for (let i = 0; i + 1 < r.bytes.length; i += 2) s += String.fromCharCode((r.bytes[i] << 8) | r.bytes[i + 1]); return s; } return String.fromCharCode(...r.bytes); }
export function writeName(recs) {
  recs.sort((a, b) => a.pid - b.pid || a.eid - b.eid || a.lid - b.lid || a.nid - b.nid);
  const total = recs.reduce((s, r) => s + r.bytes.length, 0); const strOff = 6 + recs.length * 12;
  const out = new Uint8Array(strOff + total); const dv = new DataView(out.buffer);
  dv.setUint16(0, 0); dv.setUint16(2, recs.length); dv.setUint16(4, strOff);
  let off = 0; recs.forEach((r, i) => { const o = 6 + i * 12; dv.setUint16(o, r.pid); dv.setUint16(o + 2, r.eid); dv.setUint16(o + 4, r.lid); dv.setUint16(o + 6, r.nid); dv.setUint16(o + 8, r.bytes.length); dv.setUint16(o + 10, off); out.set(r.bytes, strOff + off); off += r.bytes.length; });
  return out;
}
// Eintrag setzen (Windows Englisch; vorhandene Mac-Einträge derselben ID werden mitgeändert)
export function setNameRec(recs, nid, text, pid = 3, eid = 1, lid = 0x409) {
  const put = (p, e, l, bytes) => { const r = recs.find((x) => x.pid === p && x.eid === e && x.lid === l && x.nid === nid); if (r) r.bytes = bytes; else recs.push({ pid: p, eid: e, lid: l, nid, bytes }); };
  put(pid, eid, lid, pid === 1 ? macRoman(text) : utf16(text));
  if (pid === 3) for (const r of recs) if (r.pid === 1 && r.nid === nid) r.bytes = macRoman(text);
}
// „Name Table Entry“: "10; Text", "10 3 1 1033; Text" oder "10 1 0 0; Text"
export function parseNameEntry(v) {
  const m = /^\s*(\d+)(?:\s+(\d+)\s+(\d+)\s+(\d+))?\s*;\s*([\s\S]*)$/.exec(String(v)); if (!m) return null;
  return { nid: +m[1], pid: m[2] != null ? +m[2] : 3, eid: m[3] != null ? +m[3] : 1, lid: m[4] != null ? +m[4] : 0x409, text: m[5] };
}

// Nach dem Bauen: Parameter in die fertigen Bytes schreiben (OTF oder TTF, nicht WOFF)
export function applyExportParams(bytes, project, opts = {}) {
  const P = (n) => cpValue(project, n);
  const { flavor, tables } = readTables(bytes); let touched = false;
  // name-Tabelle
  if (tables.name) {
    const recs = readName(tables.name); let ch = false;
    const desc = P('openTypeNameDescription'); if (desc != null && desc !== '') { setNameRec(recs, 10, desc); ch = true; }
    const smp = P('openTypeNameSampleText'); if (smp != null && smp !== '') { setNameRec(recs, 19, smp); ch = true; }
    for (const [pn, nid] of [['styleMapFamilyName', 1], ['styleMapStyleName', 2], ['uniqueID', 3], ['postscriptFullName', 4], ['versionString', 5], ['preferredFamilyName', 16], ['preferredSubfamilyName', 17], ['compatibleFullName', 18], ['WWSFamilyName', 21], ['WWSSubfamilyName', 22]]) { let v = P(pn); if (v == null || v === '') continue; if (pn === 'versionString') v = versionText(v, project.version); setNameRec(recs, nid, v); if (nid === 18) setNameRec(recs, 18, v, 1, 0, 0); ch = true; }
    /* Eigenschaften aus der Schriftinfo (weitere Einträge, Übersetzungen) */
    for (const r of nameRecordsOf(project.props)) { let nid = r.nid; if (nid === 1 && recs.some((q) => q.pid === 3 && q.nid === 16)) nid = 16; setNameRec(recs, nid, r.text, 3, 1, r.lid); ch = true; }
    /* lokalisierte Namenslisten (Glyphs 3): [{language, value}] oder Text */
    for (const [pn, nid] of [['styleMapFamilyNames', 1], ['styleMapStyleNames', 2], ['preferredFamilyNames', 16], ['preferredSubfamilyNames', 17]]) for (const e of locList(P(pn))) { setNameRec(recs, nid, e.value, 3, 1, e.lid); ch = true; }
    /* styleNames (Handbuch): lokalisierte Stilnamen → name-ID 2 bzw. 17, wenn es typografische Namen gibt */
    for (const e of locList(P('styleNames'))) { if (opts.variable) break; setNameRec(recs, recs.some((r) => r.pid === 3 && r.nid === 17) ? 17 : 2, e.value, 3, 1, e.lid); ch = true; }
    if (opts.variable) {
      const st = P('Variable Font Style Name') ?? P('variableStyleName') ?? P('Variable SubfamilyName');
      const fam1 = (recs.find((r) => r.pid === 3 && r.nid === 16) || recs.find((r) => r.pid === 3 && r.nid === 1));
      if (st) { const famT = fam1 ? decodeName(fam1) : ''; setNameRec(recs, recs.some((r) => r.nid === 17) ? 17 : 2, String(st)); if (recs.some((r) => r.nid === 17) && !recs.some((r) => r.nid === 2)) setNameRec(recs, 2, String(st)); if (famT) setNameRec(recs, 4, famT + ' ' + st); ch = true; }
      for (const e of locList(P('variableStyleNames'))) { setNameRec(recs, recs.some((r) => r.nid === 17) ? 17 : 2, e.value, 3, 1, e.lid); ch = true; }
      const ps = P('variablePostscriptFontName'); if (ps) { setNameRec(recs, 6, String(ps).replace(/[^\x21-\x7e]|[\[\](){}<>\/%]/g, '')); ch = true; }
    }
    for (const c of (project.customParams || []).filter((x) => x && x.name === 'Name Table Entry' && !x.disabled)) for (const v of [].concat(c.value)) { const e = parseNameEntry(v); if (e) { setNameRec(recs, e.nid, e.text, e.pid, e.eid, e.lid); ch = true; } }
    if (opts.variable) { const fam = P('Variable Font Family Name'); if (fam) { const old = (recs.find((r) => r.pid === 3 && r.nid === 1) || {}); const oldFam = old.bytes ? decodeName(old) : ''; for (const nid of [1, 16]) if (recs.some((r) => r.nid === nid)) setNameRec(recs, nid, fam); for (const nid of [4, 6]) { const r = recs.find((x) => x.pid === 3 && x.nid === nid); if (r && oldFam) { const s = decodeName(r); setNameRec(recs, nid, nid === 6 ? s.replace(oldFam.replace(/\s+/g, ''), fam.replace(/\s+/g, '')) : s.replace(oldFam, fam)); } } ch = true; } }
    /* Text-Tokens {{{…}}} in Namenseinträgen (z. B. Copyright {{{familyName}}}) */
    for (const r of recs) { const t = decodeName(r); if (!t.includes('{{{')) continue; const nt = expandTextTokens(t, project, opts); r.bytes = r.pid === 1 ? macRoman(nt) : utf16(nt); ch = true; }
    if (ch) { tables.name = writeName(recs); touched = true; }
  }
  /* Mac-Einträge: „Compatible name Table“ (alte Mac-Programme: Familie+Stil in ID 1, ID 2 Regular) und „Export Mac Name Table Entries“ = aus */
  { const off = P('Export Mac Name Table Entries'); const comp = P('Compatible name Table') ?? P('Compatible Name Table'); const no = (v) => v === 0 || v === false || v === '0' || v === 'false';
    if (tables.name && ((comp != null && !no(comp)) || (off != null && no(off)))) { let recs = readName(tables.name); const w = (n) => { const r = recs.find((x) => x.pid === 3 && x.lid === 0x409 && x.nid === n); return r ? decodeName(r) : ''; };
      if (comp != null && !no(comp)) { const fam = w(16) || w(1), sty = w(17) || w(2) || 'Regular'; recs = recs.filter((r) => !(r.pid === 1 && (r.nid === 16 || r.nid === 17))); setNameRec(recs, 1, sty === 'Regular' ? fam : fam + ' ' + sty, 1, 0, 0); setNameRec(recs, 2, 'Regular', 1, 0, 0); setNameRec(recs, 4, sty === 'Regular' ? w(4) || fam : fam + ' ' + sty, 1, 0, 0); }
      if (off != null && no(off)) recs = recs.filter((r) => r.pid !== 1);
      tables.name = writeName(recs); touched = true; } }
  // name-IDs, die nicht in die Datei sollen („Prevent Name ID“)
  const prevent = [].concat(...allOf(project.customParams, 'Prevent Name ID').map((v) => listOf(v))).map(Number).filter((x) => x >= 0);
  if (prevent.length && tables.name) { const recs = readName(tables.name).filter((r) => !prevent.includes(r.nid)); tables.name = writeName(recs); touched = true; }
  // post: Festbreite und Tabellenversion
  if (tables.post) {
    let post = tables.post.slice(); let ch = false;
    const fp = P('isFixedPitch'); if (fp !== undefined) { new DataView(post.buffer).setUint32(12, on(fp) ? 1 : 0); ch = true; }
    const pt = P('Post Table Type'); if ((pt != null && +pt === 3) || (opts.web && on(P('Remove post names for webfonts')))) { post = post.slice(0, 32); new DataView(post.buffer).setUint32(0, 0x00030000); ch = true; }
    if (ch) { tables.post = post; touched = true; }
  }
  // OpenType-Layout weglassen („Export OpenType“ aus)
  { const eo = P('Export OpenType'); if (eo !== undefined && !on(eo)) for (const t of ['GSUB', 'GPOS', 'GDEF']) if (tables[t]) { delete tables[t]; touched = true; } }
  // STAT weglassen („Export STAT Table“ aus)
  { const es = P('Export STAT Table'); if (es !== undefined && !on(es) && tables.STAT) { delete tables.STAT; touched = true; } }
  // meta-Tabelle (dlng/slng)
  { const mt = metaTable(P('meta Table')); if (mt) { tables.meta = mt; touched = true; } }
  // OS/2: PANOSE, Unicode- und Codepage-Bereiche
  if (tables['OS/2']) {
    const os2 = tables['OS/2'].slice(); const dv = new DataView(os2.buffer); let ch = false;
    const vid = P('vendorID'); if (vid) { const v = (String(vid) + '    ').slice(0, 4); for (let i = 0; i < 4; i++) dv.setUint8(58 + i, v.charCodeAt(i) & 127); ch = true; }
    const pan = P('panose'); if (pan != null) { const a = listOf(pan).map((x) => +x || 0); for (let i = 0; i < 10; i++) dv.setUint8(32 + i, a[i] || 0); ch = true; }
    const ur = P('unicodeRanges'); if (ur != null) { const w = [0, 0, 0, 0]; for (const b of listOf(ur).map(Number)) if (b >= 0 && b < 128) w[b >> 5] = (w[b >> 5] | (1 << (b & 31))) >>> 0; for (let i = 0; i < 4; i++) dv.setUint32(42 + i * 4, w[i]); ch = true; }
    const cr = P('codePageRanges'); if (cr != null && os2.length >= 86) { const w = [0, 0]; for (const b of listOf(cr).map((x) => CODEPAGE_BITS[x] ?? +x)) if (b >= 0 && b < 64) w[b >> 5] = (w[b >> 5] | (1 << (b & 31))) >>> 0; dv.setUint32(78, w[0]); dv.setUint32(82, w[1]); ch = true; }
    const wws = P('Has WWS Names'); if (wws !== undefined) { const f = dv.getUint16(62); dv.setUint16(62, on(wws) ? f | 256 : f & ~256); ch = true; }
    /* Durchstreichen: Schrift/Instanz, sonst nächster Master */
    for (const [pn, off] of [['subscriptXSize', 10], ['subscriptYSize', 12], ['subscriptXOffset', 14], ['subscriptYOffset', 16], ['superscriptXSize', 18], ['superscriptYSize', 20], ['superscriptXOffset', 22], ['superscriptYOffset', 24], ['strikeoutSize', 26], ['strikeoutPosition', 28]]) { /* Hoch-/Tiefstellung (OS/2) wie Glyphs */ const v = P(pn) ?? masterCp(project, opts.instance, pn); if (v != null && v !== '' && !isNaN(+v)) { dv.setInt16(off, Math.round(+v)); ch = true; } }
    if (ch) { tables['OS/2'] = os2; touched = true; }
  }
  return touched ? writeTables(flavor, tables) : bytes;
}
// Text-Tokens wie Glyphs: {{{familyName}}}, {{{styleName}}}, {{{fullName}}}, {{{versionMajor}}} …, Zahlwerte ({{{stem}}}) und {{{zero:width}}}
/* Programmversion und Build-Nummer (beim Bauen eingesetzt; Tests und Node: Platzhalter) */
const APP_VER = typeof __DUCTUS_VERSION__ !== 'undefined' ? __DUCTUS_VERSION__ : '0', APP_BUILD = typeof __DUCTUS_BUILD__ !== 'undefined' ? __DUCTUS_BUILD__ : '0';
export function expandTextTokens(text, project, opts = {}) {
  const inst = opts.instance || {}; const fam = inst.familyName || project.familyName || ''; const style = inst.name || project.styleName || 'Regular';
  const [maj, min] = String(project.version || '1.000').split('.');
  const nums = {}; { const ms = project.masters || []; const loc = inst.loc != null ? +inst.loc : null; const m = loc == null ? ms[0] : ms.slice().sort((a, b) => Math.abs(+a.loc - loc) - Math.abs(+b.loc - loc))[0]; Object.assign(nums, project.masterNumberValues || {}, (m && m.numberValues) || {}); }
  const V = { familyName: fam, styleName: style, fullName: (fam + ' ' + style).trim(), name: style, postscriptFontName: inst.postscriptFontName || (fam + '-' + style).replace(/\s+/g, ''), versionMajor: String(+maj || 0), versionMinor: String(+(min || 0)), versionString: APP_VER /* Handbuch: Programmversion */, fontVersionString: 'Version ' + (+maj || 0) + '.' + String(+(min || 0)).padStart(3, '0'), buildNumber: APP_BUILD,
    designer: project.designer || '', designerURL: project.designerURL || '', manufacturer: project.manufacturer || '', manufacturerURL: project.manufacturerURL || '', copyright: project.copyright || '', license: project.license || '', licenseURL: project.licenseURL || '', unitsPerEm: String(project.unitsPerEm || 1000), date: project.date || '', year: String(new Date(project.date || Date.now()).getFullYear() || new Date().getFullYear()), weightClass: String(inst.weightClass || 400), widthClass: String(inst.widthClass || 5) };
  return String(text).replace(/\{\{\{\s*([^}]+?)\s*\}\}\}/g, (all, k) => {
    const gm = /^([^:]+):(width|LSB|RSB)$/.exec(k); if (gm) { const m = opts.metrics && opts.metrics[gm[1]]; if (!m) return all; return String(Math.round(gm[2] === 'width' ? m.advance : gm[2] === 'LSB' ? m.lsb : m.rsb)); }
    if (k in V) return V[k]; if (k in nums) return String(nums[k]);
    /* Handbuch: Key-Path auf Instanz bzw. Schrift (z. B. {{{weightClass}}}, {{{axes.0.name}}}, {{{font.familyName}}}) */
    const walk = (o, path) => { let x = o; for (const part of path) { if (x == null) return undefined; x = Array.isArray(x) && /^\d+$/.test(part) ? x[+part] : x[part]; } return x; };
    const parts = k.split('.'); const roots = parts[0] === 'font' ? [[project, parts.slice(1)]] : parts[0] === 'instance' ? [[inst, parts.slice(1)]] : [[inst, parts], [project, parts]];
    for (const [o, pth] of roots) { const v = walk(o, pth); if (v != null && typeof v !== 'object') return String(v); }
    return all; });
}
// Liste lokalisierter Werte → [{lid, value}]; Sprache als OT-Tag (DEU), „dflt“ = Englisch
function locList(v) {
  if (v == null || v === '') return [];
  const lidOf = (l) => { const t = String(l || 'dflt').toUpperCase(); if (t === 'DFLT' || t === 'ENG') return 0x409; const x = LANGS.find((q) => q[0] === t); return x ? x[2] : null; };
  if (typeof v === 'string') return [{ lid: 0x409, value: v }];
  return [].concat(v).map((e) => (e && typeof e === 'object' ? { lid: lidOf(e.language), value: String(e.value ?? '') } : { lid: 0x409, value: String(e) })).filter((e) => e.lid && e.value);
}
const on = (v) => v === true || (v !== false && v !== '' && v != null && !!+v);
// Wert eines Master-Parameters: Master an der Stelle der Instanz, sonst der erste Master, der ihn hat
export function masterCp(project, inst, name) {
  const ms = project.masters || []; const own = (m) => m.customParams || (project.masterParams || {})[m.name] || [];
  const has = ms.filter((m) => own(m).some((c) => c && c.name === name && !c.disabled));
  if (!has.length) { const mp = project.masterParams || {}; for (const k in mp) { const c = (mp[k] || []).find((x) => x && x.name === name && !x.disabled); if (c) return c.value; } return undefined; }
  const loc = inst && inst.loc != null ? +inst.loc : null;
  const m = loc == null ? has[0] : has.slice().sort((a, b) => Math.abs(+a.loc - loc) - Math.abs(+b.loc - loc))[0];
  return own(m).find((c) => c && c.name === name && !c.disabled).value;
}
// „meta Table“: Liste aus {tag, data} oder Zeilen „dlng: Latn, Cyrl“
export function metaTable(v) {
  if (v == null || v === '') return null;
  const items = [].concat(v).flatMap((x) => (x && typeof x === 'object' ? [x] : String(x).split(/\n+/).map((l) => { const m = /^\s*(\w{4})\s*[:;=]\s*(.*)$/.exec(l); return m ? { tag: m[1], data: m[2] } : null; }))).filter((x) => x && x.tag);
  if (!items.length) return null;
  const enc = new TextEncoder(); const datas = items.map((x) => enc.encode(String(x.data ?? '').trim()));
  const head = 16 + items.length * 12; const out = new Uint8Array(head + datas.reduce((s, d) => s + d.length, 0)); const dv = new DataView(out.buffer);
  dv.setUint32(0, 1); dv.setUint32(4, 0); dv.setUint32(8, 0); dv.setUint32(12, items.length);
  let off = head; items.forEach((x, i) => { const t = (String(x.tag) + '    ').slice(0, 4); for (let k = 0; k < 4; k++) out[16 + i * 12 + k] = t.charCodeAt(k); dv.setUint32(16 + i * 12 + 4, off); dv.setUint32(16 + i * 12 + 8, datas[i].length); out.set(datas[i], off); off += datas[i].length; });
  return out;
}
// Vor dem Bauen: Schalter, die den Aufbau ändern („Export PostScript Hints“ aus)
export function buildProject(pj) {
  const v = cpValue(pj, 'Export PostScript Hints');
  return v !== undefined && !on(v) ? Object.assign({}, pj, { psHinting: false, psStemHints: false }) : pj;
}
// „versionString“: %d.%03d bzw. {version} wird durch die Versionsnummer ersetzt
function versionText(v, ver) { const [maj, min] = String(ver || '1.000').split('.'); const mi = +(min || 0); return String(v).replace('%d.%03d', (+maj || 0) + '.' + String(mi).padStart(3, '0')).replace(/\{version\}/g, String(ver || '1.000')); }
// Glyphs schreibt Codepages als Nummer (1252) oder als Bit; beides wird verstanden
export const CODEPAGE_BITS = { 1252: 0, 1250: 1, 1251: 2, 1253: 3, 1254: 4, 1255: 5, 1256: 6, 1257: 7, 1258: 8, 874: 16, 932: 17, 936: 18, 949: 19, 950: 20, 1361: 21, 869: 48, 866: 49, 865: 50, 864: 51, 863: 52, 862: 53, 861: 54, 860: 55, 857: 56, 855: 57, 852: 58, 775: 59, 737: 60, 708: 61, 850: 62, 437: 63 };
// Parameter, die Ductus beim Export umsetzt (für die Anzeige „saved only“ in der Schriftinfo)
export const EXPORT_PARAMS = ['vendorID', 'Export Mac Name Table Entries', 'Compatible name Table', 'Export Glyphs', 'Reencode Glyphs', 'Remove Features', 'Replace Feature', 'Add Feature', 'Remove Classes', 'Replace Class', 'Add Class', 'Replace Prefix', 'Add Prefix', 'Remove Prefixes', 'styleMapFamilyName', 'styleMapStyleName', 'uniqueID', 'postscriptFullName', 'versionString', 'preferredFamilyName', 'preferredSubfamilyName', 'compatibleFullName', 'WWSFamilyName', 'WWSSubfamilyName', 'fileName', 'Export Folder', 'Save as TrueType', 'Webfont Formats', 'openTypeNameDescription', 'openTypeNameSampleText', 'Name Table Entry', 'panose', 'unicodeRanges', 'codePageRanges', 'Remove Glyphs', 'Keep Glyphs', 'Rename Glyphs', 'Variable Font Family Name', 'Variable Font File Name', 'Default Layer Width', 'Disable Subroutines', 'Decompose Glyphs', 'Prevent Name ID', 'isFixedPitch', 'Post Table Type', 'Remove post names for webfonts', 'Export OpenType', 'meta Table', 'Has WWS Names', 'strikeoutSize', 'strikeoutPosition', 'Export PostScript Hints', 'Export TrueType Hints', 'blueFuzz', 'blueScale', 'blueShift', 'styleMapFamilyNames', 'styleMapStyleNames', 'preferredFamilyNames', 'preferredSubfamilyNames', 'Variable Font Style Name', 'variableStyleName', 'Variable SubfamilyName', 'variableStyleNames', 'variablePostscriptFontName', 'Export STAT Table', 'Disable autohinting for glyphs', 'Ignore out of bounds instances', 'Instance Preview', 'Optical Size', 'Italic Style Linking', 'Keep Kerning in one Lookup'];
