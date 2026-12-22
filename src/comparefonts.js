// Ductus – Edit › Compare Fonts… (Arbeitsweise wie im Glyphs-Handbuch, eigene Umsetzung):
// die offene Schrift mit einer zweiten Datei (.glyphs, OTF, TTF) vergleichen, je ein Master links und rechts.
// Liste der Glyphen mit Unterschied (nur hier / nur dort / Umriss / Breite / Komponenten / Anker), Vorschau beider Seiten,
// „Use Right“ übernimmt die Fassung der anderen Datei in den linken Master (rückgängig machbar).
import { app, cmd, cmdById, editFont, toast, changed } from './app.js';
import { dialog } from './main.js';
import { loadFontFromText, download } from './io.js';
import { buildGlyphsText } from './glyphsio.js';
import { fontFromOpenType } from './importer.js';
import { allDocs, docLabel, switchDoc } from './docs.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = (v) => Math.round(+v * 10) / 10;
const sigPaths = (L) => JSON.stringify((L.paths || []).map((P) => [!!P.closed, P.pts.map((q) => [q.a, q.l, q.r].map((p) => [R(p[0]), R(p[1])]))]));
const sigComps = (L) => JSON.stringify((L.components || []).map((c) => [c.ref, R(c.x || 0), R(c.y || 0), R(c.sx ?? 1), R(c.sy ?? 1), R(c.angle || 0)]));
const sigAnch = (L) => JSON.stringify((L.anchors || []).map((a) => [a.name, R(a.x), R(a.y)]).sort());
// Unterschiede zwischen Font A (Master ma) und Font B (Master mb)
export function compareFonts(A, ma, B, mb) {
  const out = []; const names = new Set([...A.glyphs.map((g) => g.name), ...B.glyphs.map((g) => g.name)]);
  for (const n of names) {
    const ga = A.glyph(n), gb = B.glyph(n);
    if (!ga) { out.push({ name: n, kinds: ['only in other'] }); continue; } if (!gb) { out.push({ name: n, kinds: ['only here'] }); continue; }
    const La = ga.layers[ma], Lb = gb.layers[mb]; if (!La || !Lb) continue; const kinds = [];
    if (sigPaths(La) !== sigPaths(Lb)) kinds.push('outline'); if (R(La.width) !== R(Lb.width)) kinds.push('width');
    if (sigComps(La) !== sigComps(Lb)) kinds.push('components'); if (sigAnch(La) !== sigAnch(Lb)) kinds.push('anchors');
    if ((ga.unicode ?? null) !== (gb.unicode ?? null)) kinds.push('unicode');
    if (kinds.length) out.push({ name: n, kinds });
  }
  return out.sort((x, y) => (A.glyphs.findIndex((g) => g.name === x.name) + 1 || 1e9) - (A.glyphs.findIndex((g) => g.name === y.name) + 1 || 1e9));
}
function svgOf(F, n, m, h = 64) {
  const g = F.glyph(n); if (!g || !g.layers[m]) return '<span class="cfNone">–</span>';
  const P = F.project; const asc = +P.ascender || 800, desc = +P.descender || -200; const w = Math.max(1, +g.layers[m].width || 500); let d = '';
  try { for (const Q of F.flatPaths(n, m)) { const k = Q.pts.length; if (!k) continue; d += 'M' + Q.pts[0].a[0] + ' ' + -Q.pts[0].a[1]; for (let i = 0; i < (Q.closed !== false ? k : k - 1); i++) { const a = Q.pts[i], b = Q.pts[(i + 1) % k]; d += 'C' + a.r[0] + ' ' + -a.r[1] + ' ' + b.l[0] + ' ' + -b.l[1] + ' ' + b.a[0] + ' ' + -b.a[1]; } if (Q.closed !== false) d += 'Z'; } } catch (e) { /* */ }
  return '<svg height="' + h + '" width="' + Math.round(h * w / (asc - desc)) + '" viewBox="0 ' + -asc + ' ' + w + ' ' + (asc - desc) + '"><rect x="0" y="' + -asc + '" width="' + w + '" height="' + (asc - desc) + '" fill="#f7f9fd"/><path d="' + d + '" fill="#1d2430"/></svg>';
}
// rechte Fassung in den linken Master übernehmen
export function useRight(A, ma, B, mb, names) {
  editFont('Use Right (Compare Fonts)', (F) => {
    for (const n of names) { const gb = B.glyph(n); if (!gb || !gb.layers[mb]) continue; let ga = F.glyph(n); if (!ga) { ga = F.addGlyph(n); if (gb.unicode != null) ga.unicode = gb.unicode; for (const m of F.masters) if (!ga.layers[m]) ga.layers[m] = { width: gb.layers[mb].width, paths: [], components: [], anchors: [] }; }
      const L = JSON.parse(JSON.stringify(gb.layers[mb])); delete L.meta; delete L.keys; ga.layers[ma] = Object.assign(ga.layers[ma] || {}, { paths: L.paths || [], components: L.components || [], anchors: L.anchors || [], width: L.width }); }
  });
  changed('font');
}
// linke Fassung (diese Schrift) in die andere Datei übernehmen – nur im Speicher, Speichern über „Save Other File…“
export function useLeft(A, ma, B, mb, names) { let n = 0;
  for (const nm of names) { const ga = A.glyph(nm); if (!ga || !ga.layers[ma]) continue; let gb = B.glyph(nm); if (!gb) { gb = B.addGlyph(nm); if (ga.unicode != null) gb.unicode = ga.unicode; for (const m of B.masters) if (!gb.layers[m]) gb.layers[m] = { width: ga.layers[ma].width, paths: [], components: [], anchors: [] }; }
    const L = JSON.parse(JSON.stringify(ga.layers[ma])); gb.layers[mb] = Object.assign(gb.layers[mb] || {}, { paths: L.paths || [], components: L.components || [], anchors: L.anchors || [], width: L.width }); n++; }
  if (B.touch) B.touch(); return n; }
async function pickFile() {
  return new Promise((res) => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.glyphs,.otf,.ttf,.woff'; inp.onchange = () => res(inp.files[0] || null); inp.click(); });
}
export async function loadOther(file) {
  if (/\.glyphs$/i.test(file.name)) return loadFontFromText(await file.text(), file.name);
  return fontFromOpenType(new Uint8Array(await file.arrayBuffer()), file.name);
}
// ---------- Edit › Compare Fonts… (Handbuch: zwei Spalten, Gruppen Font Info / Master Metrics / Glyphs / Kerning, Zeile wählen, Use Left / Use Right)
const INFO_KEYS = [['familyName', 'Family Name'], ['designer', 'Designer'], ['designerURL', 'Designer URL'], ['manufacturer', 'Manufacturer'], ['manufacturerURL', 'Manufacturer URL'],
  ['copyright', 'Copyright'], ['license', 'License'], ['version', 'Version'], ['unitsPerEm', 'Units per Em'], ['date', 'Date'], ['note', 'Note']];
const MET_KEYS = [['ascender', 'Ascender'], ['capHeight', 'Cap Height'], ['xHeight', 'x-Height'], ['descender', 'Descender'], ['italicAngle', 'Italic Angle']];
const ZONE_KEYS = [['ascender', 'Ascender Overshoot'], ['capHeight', 'Cap Height Overshoot'], ['xHeight', 'x-Height Overshoot'], ['baseline', 'Baseline Overshoot'], ['descender', 'Descender Overshoot']];
const fmt = (v) => (v == null || v === '' ? '--' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const same = (a, b) => fmt(a) === fmt(b);
const mObj = (F, m) => (F.project.masters || []).find((x) => x.name === m) || {};
const kernVal = (k, m) => (k ? (k.mv && k.mv[m] != null ? k.mv[m] : k.value) : null);
const kernFind = (F, l, r) => (F.project.kerning || []).find((k) => k.left === l && k.right === r);
// Wertzeilen beider Seiten: [{ key, grp, label, l, r }]
export function compareValues(A, ma, B, mb) {
  const out = []; const MA = mObj(A, ma), MB = mObj(B, mb);
  if (A !== B) for (const [k, lab] of INFO_KEYS) { const l = A.project[k], r = B.project[k]; if (l == null && r == null) continue; out.push({ key: 'info:' + k, grp: 'info', label: lab, l, r }); }
  for (const [k, lab] of MET_KEYS) out.push({ key: 'met:' + k, grp: 'met', label: lab, l: MA[k] ?? A.project[k], r: MB[k] ?? B.project[k] });
  for (const [k, lab] of ZONE_KEYS) { const l = (MA.zones || {})[k], r = (MB.zones || {})[k]; if (l == null && r == null) continue; out.push({ key: 'zone:' + k, grp: 'met', label: lab, l, r }); }
  const sa = MA.stemValues || [], sb = MB.stemValues || [], defs = A.project.stemDefs || [];
  for (let i = 0; i < Math.max(sa.length, sb.length); i++) out.push({ key: 'stem:' + i, grp: 'met', label: 'Stem ' + ((defs[i] && defs[i].name) || i + 1), l: sa[i], r: sb[i] });
  const ems = A.project.extraMetrics || [], ea = MA.extraMetricValues || [], eb = MB.extraMetricValues || [];
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) out.push({ key: 'xm:' + i, grp: 'met', label: (ems[i] && (ems[i].name || ems[i].type)) || 'Metric ' + (i + 1), l: ea[i] && ea[i].pos, r: eb[i] && eb[i].pos });
  const pairs = new Map(); for (const F of [A, B]) for (const k of F.project.kerning || []) pairs.set(k.left + '\u0001' + k.right, [k.left, k.right]);
  for (const [id, [l, r]] of pairs) { const vl = kernVal(kernFind(A, l, r), ma), vr = kernVal(kernFind(B, l, r), mb); if (!same(vl, vr)) out.push({ key: 'kern:' + id, grp: 'kern', label: l + '  ' + r, l: vl, r: vr }); }
  return out;
}
// einen Wert von S/ms nach T/mt schreiben
function writeValue(key, S, ms, T, mt) {
  const [kind, rest] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  const MS = mObj(S, ms), MT = mObj(T, mt);
  if (kind === 'info') { const v = S.project[rest]; if (v == null) delete T.project[rest]; else T.project[rest] = JSON.parse(JSON.stringify(v)); }
  else if (kind === 'met') MT[rest] = MS[rest] ?? S.project[rest];
  else if (kind === 'zone') { const v = (MS.zones || {})[rest]; MT.zones = MT.zones || {}; if (v == null) delete MT.zones[rest]; else MT.zones[rest] = v; }
  else if (kind === 'stem') { const i = +rest; MT.stemValues = MT.stemValues || []; MT.stemValues[i] = (MS.stemValues || [])[i] ?? 0; }
  else if (kind === 'xm') { const i = +rest; MT.extraMetricValues = MT.extraMetricValues || []; const v = (MS.extraMetricValues || [])[i]; MT.extraMetricValues[i] = v ? { ...v } : { pos: 0, over: 0 }; }
  else if (kind === 'kern') { const [l, r] = rest.split('\u0001'); const v = kernVal(kernFind(S, l, r), ms); const K = (T.project.kerning = T.project.kerning || []); let k = kernFind(T, l, r);
    if (v == null) { if (k) { if (k.mv) delete k.mv[mt]; if (!k.mv || !Object.keys(k.mv).length || T.masters.length < 2) K.splice(K.indexOf(k), 1); } return; }
    if (!k) { k = { left: l, right: r, mv: {}, value: v }; K.push(k); }
    if (!k.mv) { k.mv = {}; for (const m of T.masters) k.mv[m] = k.value; }
    k.mv[mt] = v; if (mt === T.masters[0]) k.value = v; }
}
export async function openCompare(otherFont, label) {
  if (!app.font) return; let A = app.font;
  /* Handbuch (hb 4635-4640): oben zwei Datei-Wähler aus allen geöffneten Schriften; zweimal dieselbe Datei vergleicht ihre Master */
  const others = allDocs().filter((d) => !d.current).map((d) => ({ F: d.font, label: docLabel(d), doc: d.id })); if (otherFont) others.push({ F: otherFont, label: label || 'Other' });
  let si = otherFont ? others.length : others.length ? 1 : 0; // 0 = dieselbe Schrift (anderer Master), sonst others[si-1]
  const curLabel = () => docLabel({ fileName: app.fileName, current: true });
  const B = () => (si ? others[si - 1].F : A);
  let ma = app.master, mb = si ? (B().masters.includes(app.master) ? app.master : B().masters[0]) : (A.masters.find((m) => m !== ma) || ma);
  let only = 'all'; let leftUsed = 0; let sel = null; const open = { info: true, met: true, glyphs: true, kern: true };
  const grp = (id, title, n, inner) => '<div class="cfGrp' + (open[id] ? ' open' : '') + '"><button type="button" class="cfGrpH" data-cfgrp="' + id + '"><span class="cfTw"></span>' + title + ' <i>' + n + '</i></button>' + (open[id] ? inner : '') + '</div>';
  const vrow = (v) => '<div class="cfVRow' + (same(v.l, v.r) ? '' : ' diff') + (sel === v.key ? ' sel' : '') + '" data-cfv="' + esc(v.key) + '"><span>' + esc(v.label) + '</span><span>' + esc(fmt(v.l)) + '</span><span>' + esc(fmt(v.r)) + '</span></div>';
  const body = () => {
    const BB = B(); const name = si ? others[si - 1].label : curLabel();
    const diff = compareFonts(A, ma, BB, mb).filter((d) => only === 'all' || d.kinds.includes(only)); const kinds = ['all', 'outline', 'width', 'components', 'anchors', 'unicode', 'only here', 'only in other'];
    const vals = compareValues(A, ma, BB, mb); const by = (g) => vals.filter((v) => v.grp === g);
    const nd = (g) => by(g).filter((v) => !same(v.l, v.r)).length;
    const glyphs = '<div class="cfList">' + diff.slice(0, 300).map((d) => '<div class="cfRow' + (sel === 'glyph:' + d.name ? ' sel' : '') + '" data-cfrow="' + esc(d.name) + '"><span class="cfName" title="' + esc(d.name) + '">' + esc(d.name) + '</span><span class="cfKinds">' + d.kinds.map(esc).join(', ') + '</span>' + svgOf(A, d.name, ma) + svgOf(BB, d.name, mb) +
        '<span class="cfBtns">' + (BB.glyph(d.name) ? '<button class="pbtn" type="button" data-cfuse="' + esc(d.name) + '">Use Right</button>' : '') + (A.glyph(d.name) ? '<button class="pbtn" type="button" data-cfleft="' + esc(d.name) + '" title="Copy the left drawing to the right side">Use Left</button>' : '') + '</span></div>').join('') + (diff.length > 300 ? '<p class="dlgHint">… and ' + (diff.length - 300) + ' more.</p>' : '') + '</div>' +
      '<div class="cfAllBtns">' + (diff.some((d) => BB.glyph(d.name)) ? '<button class="pbtn" type="button" data-cfall>Use Right for all shown</button>' : '') + '<button class="pbtn" type="button" data-cfleftall>Use Left for all shown</button></div>';
    const vlist = (g) => '<div class="cfVList">' + by(g).map(vrow).join('') + '</div>';
    const docsL = allDocs(); return '<div class="cfHead"><label><select id="cfDocA">' + docsL.map((d) => '<option value="' + d.id + '"' + (d.current ? ' selected' : '') + '>' + esc(docLabel(d)) + '</option>').join('') + '</select> <select id="cfA">' + A.masters.map((m) => '<option' + (m === ma ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></label>' +
      '<label><select id="cfSrc"><option value="0"' + (si ? '' : ' selected') + '>' + esc(curLabel()) + '</option>' + others.map((o, i) => '<option value="' + (i + 1) + '"' + (si === i + 1 ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('') + '<option value="pick">Other File…</option></select> <select id="cfB">' + BB.masters.map((m) => '<option' + (m === mb ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></label>' +
      '<label>Show <select id="cfK">' + kinds.map((k) => '<option' + (k === only ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label></div>' +
      '<div class="cfCols"><span></span><b>' + esc(curLabel()) + ' · ' + esc(ma) + '</b><b>' + esc(name) + ' · ' + esc(mb) + '</b></div>' +
      '<div class="cfScroll">' + (A !== BB ? grp('info', 'Font Info', nd('info'), vlist('info')) : '') + grp('met', 'Master Metrics', nd('met'), vlist('met')) + grp('glyphs', 'Glyphs', diff.length, glyphs) + grp('kern', 'Kerning', by('kern').length, vlist('kern')) + '</div>' +
      '<div class="cfFoot"><button class="pbtn" type="button" data-cfvleft' + (sel ? '' : ' disabled') + ' title="Write the selected left value to the right side">Use Left</button><button class="pbtn" type="button" data-cfvright' + (sel ? '' : ' disabled') + ' title="Write the selected right value to the left side">Use Right</button>' +
      (leftUsed ? '<button class="pbtn" type="button" data-cfsave>Save Other File… (' + leftUsed + ' changed)</button>' : '') + '<span class="dlgHint">' + (diff.length ? diff.length + ' glyph(s) differ.' : 'No glyph differences.') + ' Changes to this font can be undone with Ctrl+Z.</span></div>';
  };
  const rerender = () => { const el = document.getElementById('dlgBody'); if (el) { const sc = el.querySelector('.cfScroll'); const top = sc ? sc.scrollTop : 0; el.innerHTML = body(); const s2 = el.querySelector('.cfScroll'); if (s2) s2.scrollTop = top; } };
  // Schreiben in T: diese Schrift über Undo, sonst im Speicher (mit „Save Other File…“)
  const write = (T, lab, fn) => { if (T === A) editFont(lab, () => fn()); else { fn(); if (T.touch) T.touch(); leftUsed++; } };
  const useVal = (dir) => { if (!sel) return; const BB = B();
    if (sel.startsWith('glyph:')) { const n = sel.slice(6); if (dir === 'right') useRight(A, ma, BB, mb, [n]); else if (BB === A) useRight(A, mb, A, ma, [n]); else leftUsed += useLeft(A, ma, BB, mb, [n]); }
    else if (dir === 'right') write(A, 'Use Right (Compare Fonts)', () => writeValue(sel, BB, mb, A, ma));
    else write(BB, 'Use Left (Compare Fonts)', () => writeValue(sel, A, ma, BB, mb));
    rerender(); };
  const onChange = async (e) => { const t = e.target;
    if (t.id === 'cfDocA') { /* linke Datei: dieses Dokument wird das aktive (Änderungen links laufen über dessen Rückgängig) */
      const id = +t.value; if (id !== app.docId && switchDoc(id)) { A = app.font; ma = app.master; others.splice(0, others.length, ...allDocs().filter((d) => !d.current).map((d) => ({ F: d.font, label: docLabel(d), doc: d.id })), ...others.filter((o) => o.doc == null)); si = 0; mb = A.masters.find((m) => m !== ma) || ma; } sel = null; }
    else if (t.id === 'cfA') ma = t.value; else if (t.id === 'cfB') mb = t.value; else if (t.id === 'cfK') only = t.value;
    else if (t.id === 'cfSrc') { if (t.value === 'pick') { const f = await pickFile(); if (f) { try { others.push({ F: await loadOther(f), label: f.name }); si = others.length; } catch (err) { toast('Could not read “' + f.name + '”: ' + err.message, 'err'); } } } else si = +t.value;
      const BB = B(); mb = BB.masters.includes(mb) && !(BB === A && mb === ma && A.masters.length > 1) ? mb : (BB === A ? (A.masters.find((m) => m !== ma) || ma) : (BB.masters.includes(ma) ? ma : BB.masters[0])); sel = null; }
    else return; rerender(); };
  const onClick = (e) => { const BB = B();
    const g = e.target.closest('[data-cfgrp]'); if (g) { open[g.dataset.cfgrp] = !open[g.dataset.cfgrp]; rerender(); return; }
    const ul = e.target.closest('[data-cfleft]'); if (ul) { sel = 'glyph:' + ul.dataset.cfleft; useVal('left'); return; }
    if (e.target.closest('[data-cfleftall]')) { const ns = compareFonts(A, ma, BB, mb).filter((d) => (only === 'all' || d.kinds.includes(only)) && A.glyph(d.name)).map((d) => d.name); if (BB === A) useRight(A, mb, A, ma, ns); else leftUsed += useLeft(A, ma, BB, mb, ns); toast(ns.length + ' glyph(s) copied to the right side.' + (BB === A ? '' : ' Save the other file with “Save Other File…”.'), 'ok'); rerender(); return; }
    if (e.target.closest('[data-cfsave]')) { download((si ? others[si - 1].label : 'Other').replace(/\.[^.]+$/, '') + '.glyphs', buildGlyphsText(BB), 'text/plain'); return; }
    const u = e.target.closest('[data-cfuse]'); if (u) { useRight(A, ma, BB, mb, [u.dataset.cfuse]); rerender(); return; }
    if (e.target.closest('[data-cfall]')) { const ns = compareFonts(A, ma, BB, mb).filter((d) => (only === 'all' || d.kinds.includes(only)) && BB.glyph(d.name)).map((d) => d.name); useRight(A, ma, BB, mb, ns); toast(ns.length + ' glyph(s) taken over from the right.', 'ok'); rerender(); return; }
    if (e.target.closest('[data-cfvleft]')) { useVal('left'); return; } if (e.target.closest('[data-cfvright]')) { useVal('right'); return; }
    const v = e.target.closest('[data-cfv]'); if (v) { sel = sel === v.dataset.cfv ? null : v.dataset.cfv; rerender(); return; }
    const r = e.target.closest('[data-cfrow]'); if (r && !e.target.closest('button')) { const k = 'glyph:' + r.dataset.cfrow; sel = sel === k ? null : k; rerender(); } };
  const pr = dialog('Compare Fonts', body(), [{ label: 'Close', primary: true, value: null }]);
  const db = document.getElementById('dlgBody'); db.addEventListener('change', onChange); db.addEventListener('click', onClick); document.getElementById('dialog').classList.add('cfWide');
  await pr; db.removeEventListener('change', onChange); db.removeEventListener('click', onClick); document.getElementById('dialog').classList.remove('cfWide');
}

// ---------- Edit › Compare Family… (Handbuch: eine Spalte je Dokument, Eigenschaften-Menü oben links, Filter All / Missing in One /
// Ignore If Missing in One, leere Werte „--“, fehlende Glyphe „(missing glyph)“, Doppelklick öffnet die Glyphe, Pin hält das Fenster vorn, Update liest neu)
const ATTRS = [['comps', 'Component Names'], ['anchors', 'Anchors'], ['lgroup', 'Left Kerning Group'], ['rgroup', 'Right Kerning Group'], ['glyphs', 'Glyphs']];
const MISS_SVG = '<svg class="cfmMissIc" width="26" height="26" viewBox="0 0 26 26"><circle cx="13" cy="13" r="10" fill="none" stroke="#d0453a" stroke-width="2"/><path d="M6 20L20 6" stroke="#d0453a" stroke-width="2"/></svg>';
const CF = { fonts: null, attr: 'comps', filter: 'all', q: '', onlyDiff: false, pinned: [], pin: false, masters: [] };
export function familyValue(F, n, m, attr) {
  const g = F.glyph(n); if (!g) return null; const L = g.layers[m] || {};
  if (attr === 'comps') return (L.components || []).map((c) => c.ref).join(', ');
  if (attr === 'anchors') return (L.anchors || []).map((a) => a.name).sort().join(', ');
  if (attr === 'lgroup') return g.leftGroup || '';
  if (attr === 'rgroup') return g.rightGroup || '';
  return 'glyph';
}
export function familyRows() {
  const fonts = CF.fonts; const seen = new Set(), names = []; for (const x of fonts) for (const g of x.F.glyphs) if (!seen.has(g.name)) { seen.add(g.name); names.push(g.name); }
  const m = (i) => CF.masters[i] || fonts[i].F.masters[0];
  let list = names.filter((n) => !CF.q || n.toLowerCase().includes(CF.q.toLowerCase()));
  list = list.filter((n) => { const vals = fonts.map((x, i) => familyValue(x.F, n, m(i), CF.attr)); const miss = vals.some((v) => v == null);
    if (CF.filter === 'missing' && !miss) return false; if (CF.filter === 'ignore' && miss) return false;
    if (CF.attr !== 'glyphs' && CF.filter === 'all' && !vals.some((v) => v)) return false; // „All“: nur Glyphen mit Angaben
    if (CF.onlyDiff && new Set(vals.map((v) => (v == null ? '\u0000' : v))).size < 2 && !(CF.attr === 'glyphs' && new Set(fonts.map((x, i) => { const g = x.F.glyph(n); const L = g && g.layers[m(i)] || {}; return g ? (L.paths || []).length + '/' + (L.components || []).map((c) => c.ref).join(',') : '-'; })).size > 1)) return false;
    return true; });
  return CF.pinned.filter((n) => list.includes(n)).concat(list.filter((n) => !CF.pinned.includes(n)));
}
const PIN_SVG = '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M5 1h4l-.6 4 2.6 2.4H3L5.6 5z" fill="currentColor"/><path d="M7 7.4V13" stroke="currentColor" stroke-width="1.4"/></svg>';
function famBody() {
  const fonts = CF.fonts; const list = familyRows(); const m = (i) => CF.masters[i] || fonts[i].F.masters[0];
  const head = '<div class="cfmRow cfmHead"><span></span>' + fonts.map((x, i) => '<span class="cfmCol" title="' + esc(x.label) + '"><b>' + esc(x.label) + '</b>' + (x.F.masters.length > 1 ? '<select data-cfmm="' + i + '">' + x.F.masters.map((mm) => '<option' + (mm === m(i) ? ' selected' : '') + '>' + esc(mm) + '</option>').join('') + '</select>' : '<em>' + esc(m(i)) + '</em>') + '</span>').join('') + '</div>';
  const cell = (x, i, n) => { const v = familyValue(x.F, n, m(i), CF.attr);
    if (v == null) return '<span class="cfmCell miss" data-cfmcell="' + i + '">' + (CF.attr === 'glyphs' ? MISS_SVG : '(missing glyph)') + '</span>';
    if (CF.attr === 'glyphs') return '<span class="cfmCell" data-cfmcell="' + i + '">' + svgOf(x.F, n, m(i), 48) + '<i>' + Math.round(+(x.F.glyph(n).layers[m(i)] || {}).width || 0) + '</i></span>';
    return '<span class="cfmCell txt" data-cfmcell="' + i + '">' + esc(v || '--') + '</span>'; };
  const row = (n) => { const vals = fonts.map((x, i) => familyValue(x.F, n, m(i), CF.attr)); const d = new Set(vals.map(String)).size > 1;
    return '<div class="cfmRow' + (CF.pinned.includes(n) ? ' pin' : '') + (d ? ' diff' : '') + '" data-cfmrow="' + esc(n) + '"><span class="cfmName"><button class="pbtn cfmPin" type="button" data-cfmpin="' + esc(n) + '" title="' + (CF.pinned.includes(n) ? 'Unpin' : 'Keep at the top') + '">' + (CF.pinned.includes(n) ? '★' : '☆') + '</button>' + esc(n) + '</span>' + fonts.map((x, i) => cell(x, i, n)).join('') + '</div>'; };
  return '<div class="cfmBar"><select id="cfmAttr" title="Property to compare">' + ATTRS.map(([k, l]) => '<option value="' + k + '"' + (k === CF.attr ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
    '<span class="seg cfmSeg">' + [['all', 'All'], ['missing', 'Missing in One'], ['ignore', 'Ignore If Missing in One']].map(([k, l]) => '<button type="button" class="segB' + (CF.filter === k ? ' on' : '') + '" data-cfmf="' + k + '">' + l + '</button>').join('') + '</span>' +
    '<input id="cfmQ" placeholder="Search glyph names…" value="' + esc(CF.q) + '" spellcheck="false"><label class="chk"><input type="checkbox" id="cfmD"' + (CF.onlyDiff ? ' checked' : '') + '> Only glyphs that differ</label></div>' +
    '<div class="cfmList">' + head + list.slice(0, 300).map(row).join('') + (list.length > 300 ? '<p class="dlgHint">… and ' + (list.length - 300) + ' more – narrow the search.</p>' : '') + '</div>' +
    '<p class="dlgHint cfmFoot">' + list.length + ' glyph(s) · ' + fonts.length + ' document(s). Double-click a cell to open the glyph.</p>';
}
function famRender(keepFocus) { const w = document.getElementById('cfmWin'); if (!w || w.hidden) return; const b = w.querySelector('.cfmBody'); const sc = b.querySelector('.cfmList'); const top = sc ? sc.scrollTop : 0; b.innerHTML = famBody(); const s2 = b.querySelector('.cfmList'); if (s2) s2.scrollTop = top;
  w.querySelector('[data-cfmpinwin]').classList.toggle('on', CF.pin); w.classList.toggle('pinned', CF.pin);
  if (keepFocus) { const i = b.querySelector('#cfmQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
export function closeCompareFamily() { const w = document.getElementById('cfmWin'); if (w) w.hidden = true; }
export async function openCompareFamily(extra = [], labels = []) {
  if (!app.font) return;
  /* Handbuch (hb 4649-4658): je geöffnetem Dokument eine Spalte */
  const open = allDocs(); const lbl = (d) => docLabel(d).replace(/ •$/, '');
  if (!CF.fonts || CF.fonts[0].F !== app.font) { CF.fonts = [{ F: app.font, label: lbl(open.find((d) => d.current)) }]; CF.masters = [app.master]; CF.pinned = []; }
  for (const d of open) if (!d.current && !CF.fonts.some((x) => x.F === d.font)) { CF.fonts.push({ F: d.font, label: lbl(d), doc: d.id }); CF.masters.push(d.master && d.font.masters.includes(d.master) ? d.master : d.font.masters[0]); }
  extra.forEach((F, i) => { if (!CF.fonts.some((x) => x.F === F)) { CF.fonts.push({ F, label: labels[i] || 'Font ' + (CF.fonts.length + 1) }); CF.masters.push(F.masters[0]); } });
  let w = document.getElementById('cfmWin');
  if (!w) {
    w = document.createElement('div'); w.id = 'cfmWin'; w.className = 'projWin cfmWin'; w.tabIndex = -1; document.body.appendChild(w);
    w.innerHTML = '<div class="pjHead cfmTitle"><b>Compare Family</b><button class="pbtn" type="button" data-cfmadd title="Add another font file as a column">Add Font…</button><button class="pbtn" type="button" data-cfmupd title="Read the glyph information again">Update</button><button class="pbtn cfmPinWin" type="button" data-cfmpinwin title="Keep this window in front">' + PIN_SVG + '</button><button class="pbtn" type="button" data-cfmclose title="Close (Esc)">✕</button></div><div class="cfmBody"></div>';
    w.addEventListener('mousedown', (e) => { w.classList.remove('behind'); if (e.target.closest('.cfmTitle') && !e.target.closest('button')) { const r = w.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = (ev) => { w.style.left = Math.max(0, ev.clientX - dx) + 'px'; w.style.top = Math.max(0, ev.clientY - dy) + 'px'; w.style.transform = 'none'; }; const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); e.preventDefault(); }
      if (!e.target.closest('input,select')) setTimeout(() => w.focus({ preventScroll: true })); });
    // nicht angeheftet: Klick ins Hauptfenster legt Compare Family nach hinten (wie ein Fenster hinter dem Dokument)
    document.addEventListener('mousedown', (e) => { if (!w.hidden && !CF.pin && !w.contains(e.target) && !e.target.closest('#dialog,.pop,#menuBar,.menuDrop')) w.classList.add('behind'); }, true);
    w.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeCompareFamily(); } });
    w.addEventListener('input', (e) => { if (e.target.id === 'cfmQ') { CF.q = e.target.value; famRender(true); } else if (e.target.id === 'cfmD') { CF.onlyDiff = e.target.checked; famRender(); } });
    w.addEventListener('change', (e) => { if (e.target.id === 'cfmAttr') { CF.attr = e.target.value; famRender(); } else if (e.target.dataset.cfmm != null) { CF.masters[+e.target.dataset.cfmm] = e.target.value; famRender(); } });
    w.addEventListener('click', async (e) => {
      const pb = e.target.closest('[data-cfmpin]'); if (pb) { const n = pb.dataset.cfmpin; const i = CF.pinned.indexOf(n); if (i >= 0) CF.pinned.splice(i, 1); else CF.pinned.push(n); famRender(); return; }
      const f = e.target.closest('[data-cfmf]'); if (f) { CF.filter = f.dataset.cfmf; famRender(); return; }
      if (e.target.closest('[data-cfmpinwin]')) { CF.pin = !CF.pin; famRender(); return; }
      if (e.target.closest('[data-cfmupd]')) { famRender(); toast('Compare Family updated.', 'ok'); return; }
      if (e.target.closest('[data-cfmclose]')) { closeCompareFamily(); return; }
      if (e.target.closest('[data-cfmadd]')) { const fl = await pickFile(); if (!fl) return; try { const F = await loadOther(fl); CF.fonts.push({ F, label: fl.name.replace(/\.[^.]+$/, '') }); CF.masters.push(F.masters[0]); famRender(); } catch (err) { toast('Could not read “' + fl.name + '”: ' + err.message, 'err'); } }
    });
    w.addEventListener('dblclick', (e) => { const c = e.target.closest('[data-cfmcell]'); const r = e.target.closest('[data-cfmrow]'); if (!c || !r) return; const i = +c.dataset.cfmcell; const n = r.dataset.cfmrow; const x = CF.fonts[i];
      if (x.F !== app.font) { const d = allDocs().find((y) => y.font === x.F); if (!d || !switchDoc(d.id)) { toast('“' + x.label + '” is not open as a document. Open it to edit “' + n + '”.', 'warn'); return; } }
      if (!app.font.glyph(n)) { toast('“' + n + '” is missing in this font.', 'warn'); return; }
      const m = CF.masters[i]; if (m && app.font.masters.includes(m)) app.master = m;
      window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: [n], newTab: true } })); if (!CF.pin) w.classList.add('behind'); });
  }
  w.hidden = false; w.classList.remove('behind'); famRender(); w.focus({ preventScroll: true });
}
export function initCompareFonts() {
  window.__ffCF = { compareFonts, compareValues, familyRows, CF, useRight, useLeft, openCompare, openCompareFamily, closeCompareFamily, loadText: (t, n) => loadFontFromText(t, n) };
  { const c = cmdById.get('compareFamily'); const run = () => openCompareFamily(); if (c) { c.run = run; c.enabled = () => !!app.font; delete c.todo; delete c.disabledMsg; c.syn = 'compare family fonts columns roman italic consistency'; } }
  const c = cmdById.get('compareFonts'); const run = () => openCompare();
  if (c) { c.run = run; c.enabled = () => !!app.font; delete c.todo; delete c.disabledMsg; } else cmd('compareFonts', 'Edit', 'Compare Fonts…', '', run);
  const c2 = cmdById.get('compareFonts'); if (c2) c2.syn = 'compare fonts diff other file master use right left';
}
