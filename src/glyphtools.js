// Ductus – Glyphen: Add Glyphs mit Rezepten (a+b=c, @Anker, Bereiche A:Z), Batch Rename, Glyph-Info-Fenster, eigene GlyphData
import { app, editFont, toast, saveSettings, changed } from './app.js';
import { dialog, addGlyphsFrom, renameGlyph } from './main.js';
import { pathsBounds } from './model.js';
import * as GW from '../engine/fontbuilder.js';
import { GD_ROWS, GD_CATS, GD_SUBS, GD_CASES, GD_SCRIPTS } from '../engine/glyphdata.js';
import { setCustomGlyphData, customGlyphCount } from '../engine/names.js';
import { setKernClassProvider, kernGroupClasses } from '../engine/otlayout.js';
/* Feature-Prüfungen in der Oberfläche kennen die Kerning-Gruppen als @MMK_L_/@MMK_R_ (wie Glyphs) */
setKernClassProvider(() => (app.font ? kernGroupClasses(app.font.glyphs) : null));

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wide = (on) => { const b = $('.dlgBox'); if (b) b.classList.toggle('wide', !!on); };

// ================= Rezepte =================
// "a+acutecomb=aacute", "a+ogonekcomb@ogonek=aogonek", "f+f+i=f_f_i", "exclam=exclamdown", Bereiche "A:Z" / "uni0410:uni042F"
export function parseRecipe(tok) {
  const m = /^([^=]+)=([A-Za-z_.][\w.\-]*)$/.exec(tok); if (!m) return null;
  const parts = m[1].split('+').map((x) => { const [ref, anchor] = x.split('@'); return { ref: ref.trim(), anchor: anchor ? anchor.trim() : null }; }).filter((x) => x.ref);
  return parts.length ? { target: m[2], parts } : null;
}
export function expandRange(tok) {
  const m = /^([^:]+):([^:]+)$/.exec(tok); if (!m || tok.includes('=')) return null;
  /* gleiches Suffix auf beiden Seiten (d.sc:f.sc) = Bereich der Grundglyphen, jeweils mit Suffix */
  const sp = (x) => { const i = x.indexOf('.', 1); return i > 0 && [...x.slice(0, i)].length >= 1 ? [x.slice(0, i), x.slice(i)] : [x, '']; };
  let [l, sl] = sp(m[1]), [r, sr] = sp(m[2]); if (sl !== sr) { l = m[1]; r = m[2]; sl = ''; }
  const cp = (s) => { if ([...s].length === 1) return s.codePointAt(0); const c = GW.charFromName(s); return c ? c.codePointAt(0) : null; };
  const a = cp(l), b = cp(r); if (a == null || b == null || b < a || b - a > 2000) return null;
  const out = []; for (let c = a; c <= b; c++) { const ch = String.fromCodePoint(c); if (/\p{Cn}|\p{Cc}/u.test(ch)) continue; out.push(app.font.glyphForChar(ch) + sl); } return out;
}
// Glyphe aus Komponenten bauen (alle Master). Marken setzen sich auf passende Anker; ohne Anker: nebeneinander (Ligatur) bzw. mittig darüber
export function buildRecipe(f, rec) {
  const miss = rec.parts.filter((p) => !f.glyph(p.ref)).map((p) => p.ref); if (miss.length) return miss;
  if (!f.glyph(rec.target)) f.addGlyph(rec.target);
  const info = GW.glyphInfo(rec.target) || {};
  const isMark = (n) => { const i = GW.glyphInfo(n) || {}; return i.category === 'Mark'; };
  const liga = rec.parts.length > 1 && (info.subCategory === 'Ligature' || rec.parts.every((p) => !isMark(p.ref)));
  for (const m of f.masters) {
    const L = f.layer(rec.target, m); L.paths = []; L.components = []; L.anchors = []; let x0 = 0;
    rec.parts.forEach((p, k) => {
      const C = f.layer(p.ref, m); let x = 0, y = 0, placed = k === 0;
      if (k > 0 && liga && !isMark(p.ref)) { x = x0; placed = true; }
      if (!placed) {
        const want = p.anchor ? [p.anchor] : C.anchors.filter((a) => a.name[0] === '_').map((a) => a.name.slice(1));
        for (const an of want) { const ma = C.anchors.find((a) => a.name === '_' + an) || { x: 0, y: 0 };
          for (let j = k - 1; j >= 0 && !placed; j--) { const H = f.layer(rec.parts[j].ref, m); const ha = H.anchors.find((q) => q.name === an); if (ha) { x = ha.x + L.components[j].x - ma.x; y = ha.y + L.components[j].y - ma.y; placed = true; } }
          if (placed) break; }
      }
      if (!placed) { const bb = f.bounds(rec.parts[0].ref, m), cb = pathsBounds(C.paths); if (bb && cb) x = (bb.xMin + bb.xMax) / 2 - (cb.xMin + cb.xMax) / 2; }
      L.components.push({ ref: p.ref, x: Math.round(x), y: Math.round(y) }); if (k === 0 || (liga && !isMark(p.ref))) x0 = k === 0 ? C.width : x0 + C.width;
    });
    L.width = liga ? x0 : f.layer(rec.parts[0].ref, m).width;
  }
  return [];
}
// Text aus dem Add-Glyphs-Feld: Rezepte und Bereiche selbst, alles andere wie bisher
export async function addGlyphsText(txt) {
  const toks = txt.split(/\s+/).filter(Boolean); const recs = [], plain = [], bad = [];
  for (const t of toks) { const r = parseRecipe(t); if (r) { recs.push(r); continue; } const rg = expandRange(t); if (rg) { plain.push(...rg); continue; }
    /* Handbuch „Naming Glyphs“: uni00E4 / u1F600 (auch mit Suffix) wird zum lesbaren Namen mit Unicode */
    const um = /^(?:uni([0-9A-F]{4})|u([0-9A-F]{5,6}))(\..+)?$/.exec(t); if (um) { if (app.font.project.productionNames) { plain.push(t); continue; } /* Use Custom Naming: Namen bleiben, wie getippt */ const ch = String.fromCodePoint(parseInt(um[1] || um[2], 16)); plain.push(app.font.glyphForChar(ch) + (um[3] || '')); continue; }
    const hx = /^(?:U\+|0x)([0-9A-Fa-f]{4,6})$/.exec(t); if (hx) { const c = parseInt(hx[1], 16); if (c <= 0x10ffff) { plain.push(app.font.glyphForChar(String.fromCodePoint(c))); continue; } } /* U+00E9 / 0x00EA als Unicode-Wert */
    const cs = /^([^\x00-\x7f])(\.[A-Za-z0-9_.\-]+)$/u.exec(t); if (cs) { plain.push(app.font.glyphForChar(cs[1]) + cs[2]); continue; } /* ü.sc → udieresis.sc */
    if ([...t].length > 1 && !/^[A-Za-z0-9_.\-]+$/.test(t) && /[\x21-\x7e]/.test(t)) { bad.push(t); continue; } /* Handbuch „Glyph Naming Rules“: nur A–Z a–z 0–9 _ - . */
    plain.push(t); }
  if (bad.length) toast('Not added – not a valid glyph name (only A–Z, a–z, 0–9, period, underscore, hyphen): ' + bad.slice(0, 4).join('  ') + (bad.length > 4 ? ' …' : ''), 'warn', 5000);
  if (plain.length) await addGlyphsFrom(plain.join(' '), { ask: true });
  if (!recs.length) return;
  // wie Glyphs: gibt es die Glyphe schon, fragen: ersetzen oder behalten
  const dup = recs.filter((r) => app.font.glyph(r.target)); let replace = false;
  if (dup.length) { const a = await dialog('Glyphs Already Exist', '<p>' + dup.length + ' glyph(s) already exist: <b>' + dup.slice(0, 8).map((r) => r.target).join(', ') + (dup.length > 8 ? ' …' : '') + '</b>. Replace them with the new components, or keep them as they are?</p>', [{ label: 'Cancel' }, { label: 'Keep Existing', value: 'keep' }, { label: 'Replace', primary: true, value: 'replace' }]);
    if (a !== 'keep' && a !== 'replace') return; replace = a === 'replace'; if (!replace) { for (const r of dup) recs.splice(recs.indexOf(r), 1); if (!recs.length) return; } }
  const made = []; bad.length = 0;
  editFont('Add Glyphs', (f) => { for (const r of recs) { if (replace && f.glyph(r.target)) { const g = f.glyph(r.target); for (const m of f.masters) if (g.layers[m]) { g.layers[m].paths = []; g.layers[m].components = []; g.layers[m].anchors = []; } } const miss = buildRecipe(f, r); if (miss.length) bad.push(r.target + ' (missing: ' + miss.join(', ') + ')'); else made.push(r.target); } });
  if (made.length) { app.fontSel = new Set([...(plain.length ? app.fontSel : []), ...made]); changed('font'); }
  toast((made.length ? made.length + ' glyph(s) built from recipes: ' + made.slice(0, 5).join(', ') + (made.length > 5 ? ' …' : '') : '') + (bad.length ? (made.length ? ' · ' : '') + 'Not built: ' + bad.slice(0, 3).join('; ') : ''), bad.length ? 'warn' : 'ok', 5000);
}
export async function addGlyphsDlg() {
  const r = await dialog('Add Glyphs', '<p>Characters, glyph names or recipes, separated by spaces.</p><textarea id="dlgAdd" rows="4" placeholder="ä ö ü ß a.sc A:Z f+f+i=f_f_i"></textarea>' +
    '<div class="hint agHelp"><b>ä ö ü</b> characters · <b>a.ss01 f_i</b> names · <b>A:Z</b> a range · <b>a+acutecomb=aacute</b> build from components · <b>a+ogonekcomb@ogonek=aogonek</b> on a certain anchor · <b>exclam=exclamdown</b> one component</div>', [{ label: 'Cancel' }, { label: 'Generate', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; addGlyphsText($('#dlgAdd') ? $('#dlgAdd').value : '');
}

// ================= Batch Rename =================
export function batchPlan(names, mode, a, b) {
  const out = []; let err = null;
  if (mode === 'find') { if (!a) return { list: [] }; let re; try { re = b === true ? new RegExp(a, 'g') : null; } catch (e) { return { err: 'Invalid regular expression: ' + e.message, list: [] }; } }
  for (const n of names || []) {
    let m = n;
    if (mode === 'addSuffix') { const s = String(a || '').replace(/^\.?/, '.'); if (s === '.') continue; m = n + s; }
    else if (mode === 'removeSuffix') { const s = String(a || '').replace(/^\.?/, '.'); if (s === '.') continue; if (!n.endsWith(s)) continue; m = n.slice(0, -s.length); }
    else if (mode === 'replaceSuffix') { const s1 = String(a || '').replace(/^\.?/, '.'), s2 = String(b || '').replace(/^\.?/, '.'); if (!n.endsWith(s1)) continue; m = n.slice(0, -s1.length) + (s2 === '.' ? '' : s2); }
    if (m !== n && m) out.push([n, m]);
  }
  if (mode === 'list') { for (const line of String(a || '').split(/\n|,/)) { const mm = /^\s*([^\s=]+)\s*=\s*([^\s=]+)\s*$/.exec(line); if (mm && app.font.glyph(mm[1])) out.push([mm[1], mm[2]]); else if (line.trim()) err = err || 'Not understood or not in the font: “' + line.trim() + '”'; } }
  return { list: out, err };
}
// Viele Glyphen in einem Schritt umbenennen (ein Rückgängig-Schritt); Komponenten, Kerning, Features, Metrik-Schlüssel und Reiter folgen.
// Über Zwischennamen, damit auch Tausche (a=b, b=a) gehen.
export function applyRenames(list) {
  const sources = new Set(list.map((x) => x[0])); const bad = [];
  for (const [, n] of list) { if (!/^[A-Za-z_.][\w.\-]*$/.test(n)) bad.push(n + ' (invalid)'); else if (app.font.glyph(n) && !sources.has(n)) bad.push(n); }
  if (new Set(list.map((x) => x[1])).size !== list.length) bad.push('two glyphs would get the same name');
  if (bad.length) return { ok: 0, bad };
  const map = new Map(list); const ren = (n) => (map.has(n) ? map.get(n) : n);
  const B = "[\\s\\[\\]()',;]"; const feaRe = list.length ? new RegExp('(^|' + B + ')(' + list.map(([o]) => o.replace(/[.*+?^${}()|[\]\\\-]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|') + ')(?=' + B + '|$)', 'g') : null;
  editFont('Batch Rename', (f) => {
    for (const g of f.glyphs) { if (map.has(g.name)) { g.name = map.get(g.name); const info = GW.glyphInfo(g.name); if (info && info.unicode != null && g.unicode == null && !f.glyphs.some((x) => x.unicode === info.unicode)) g.unicode = info.unicode; } }
    for (const g of f.glyphs) { for (const m in g.layers) for (const c of g.layers[m].components) c.ref = ren(c.ref); for (const k of ['lsb', 'rsb', 'width']) if (g.keys && g.keys[k]) g.keys[k] = g.keys[k].replace(/^(=\|?)([A-Za-z_.][\w.\-]*)/, (m0, a, n) => a + ren(n)); }
    for (const k of f.project.kerning || []) { k.left = ren(k.left); k.right = ren(k.right); }
    if (f.project.features && feaRe) f.project.features = f.project.features.replace(feaRe, (m0, a, n) => a + ren(n));
    f.reindex();
  });
  for (const t of app.tabs) if (t.text) t.text = t.text.map(ren);
  app.fontSel = new Set([...app.fontSel].map(ren));
  return { ok: list.length, bad: [], targets: list.map((x) => x[1]) };
}
export async function batchRenameDlg() {
  const sel = [...app.fontSel].filter((n) => app.font.glyph(n)); const scope = sel.length ? sel : app.font.glyphs.map((g) => g.name);
  const body = '<div class="seg brSeg"><button class="segB on" data-br="addSuffix">Add Suffix</button><button class="segB" data-br="removeSuffix">Remove Suffix</button><button class="segB" data-br="replaceSuffix">Replace Suffix</button><button class="segB" data-br="list">Rename List</button></div>' +
    '<p class="muted">' + (sel.length ? sel.length + ' selected glyph(s)' : 'All glyphs (nothing selected)') + '. Components, kerning, features and metrics keys follow the new names.</p>' +
    '<div id="brFields"></div><div class="hint" id="brPrev"></div>';
  let mode = 'addSuffix';
  const fields = () => { $('#brFields').innerHTML = mode === 'list' ? '<textarea id="brA" rows="5" placeholder="a=a.ss01\na.ss01=a" spellcheck="false"></textarea><div class="hint">One rename per line: old=new. Swaps work too.</div>' : mode === 'replaceSuffix' ? '<div class="brRow"><input id="brA" placeholder=".alt" spellcheck="false"><span>→</span><input id="brB" placeholder=".ss01" spellcheck="false"></div>' : '<input id="brA" placeholder="' + (mode === 'addSuffix' ? '.sc' : '.alt') + '" spellcheck="false">'; preview(); const f = $('#brA'); if (f) f.focus(); };
  const plan = () => batchPlan(mode === 'list' ? null : scope, mode, ($('#brA') || {}).value, ($('#brB') || {}).value);
  const preview = () => { const pv = plan(); $('#brPrev').textContent = pv.err ? pv.err : pv.list.length ? pv.list.slice(0, 5).map(([a, b]) => a + ' → ' + b).join(',  ') + (pv.list.length > 5 ? '  … (' + pv.list.length + ')' : '') : 'Nothing to rename.'; };
  const pr = dialog('Batch Rename', body, [{ label: 'Cancel' }, { label: 'Rename', primary: true, value: 'ok' }], { onInput: () => preview() });
  $('.brSeg').onclick = (e) => { const b = e.target.closest('[data-br]'); if (!b) return; mode = b.dataset.br; document.querySelectorAll('[data-br]').forEach((x) => x.classList.toggle('on', x === b)); fields(); };
  fields();
  if ((await pr) !== 'ok') return; const pv = plan(); if (!pv.list.length) { toast(pv.err || 'Nothing to rename.', 'warn'); return; }
  const r = applyRenames(pv.list);
  if (r.bad.length) toast('Not renamed – these names exist already: ' + r.bad.slice(0, 6).join(' '), 'warn', 6000);
  else { if (sel.length) app.fontSel = new Set(r.targets); changed('font'); toast(r.ok + ' glyph(s) renamed.', 'ok'); }
}

// ================= Glyph-Info-Fenster (Window › Glyph Info) =================
let gdCache = null;
function gdRows() {
  if (gdCache) return gdCache;
  gdCache = GD_ROWS.map((r) => ({ name: r[0], u: r[1] || '', cat: GD_CATS[r[2] - 1] || '', sub: GD_SUBS[r[3] - 1] || '', cs: GD_CASES[r[4] - 1] || '', sc: GD_SCRIPTS[r[5] - 1] || '', prod: r[6] === 1 && r[1] ? (r[1].length > 4 ? 'u' : 'uni') + r[1] : typeof r[6] === 'string' ? r[6] : '' }));
  return gdCache;
}
function customRows() { return (app.settings.customGlyphData || []).map((r) => ({ name: r.name, u: r.unicode || '', cat: r.category || '', sub: r.subCategory || '', cs: r.case || '', sc: r.script || '', custom: true })); }
export function searchGlyphData(q, limit = 200) {
  q = String(q || '').trim(); const all = customRows().concat(gdRows()); if (!q) return all.slice(0, limit);
  const lq = q.toLowerCase(); const hex = /^(u\+|uni|0x)?[0-9a-f]{4,6}$/i.test(q) ? q.replace(/^(u\+|uni|0x)/i, '').toUpperCase().padStart(4, '0') : null;
  const ch = [...q].length === 1 ? q.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') : null;
  const exact = [], starts = [], has = [];
  for (const r of all) {
    if ((ch && r.u === ch) || (hex && r.u === hex) || r.name.toLowerCase() === lq) exact.push(r);
    else if (r.name.toLowerCase().startsWith(lq)) starts.push(r);
    else if (r.prod && r.prod.toLowerCase() === lq) exact.push(r); /* Suche auch nach Produktionsnamen (Handbuch: Glyph Info zeigt ihn) */
    else if (lq.length > 1 && (r.name.toLowerCase().includes(lq) || (r.prod && r.prod.toLowerCase().includes(lq)) || r.sc === lq || r.cat.toLowerCase() === lq)) has.push(r);
    if (exact.length + starts.length > limit) break;
  }
  return exact.concat(starts, has).slice(0, limit);
}
/* Window › Glyph Info: eigenes Fenster (bleibt offen), alle Treffer (virtuelle Liste), Zeilen per Klick / Strg / Umschalt wählen */
const GI = { pick: new Set(), sortK: '', sortD: 1, rows: [], anchor: -1 };
const GW_RH = 23;
const compsOf = (r) => { if (r.comp != null) return r.comp; let out = ''; if (r.u) { const c = String.fromCodePoint(parseInt(r.u, 16)); const d = c.normalize('NFD'); if (d !== c && [...d].length > 1) out = [...d].map((x) => GW.glyphNameFor(x) || '').join(' + '); } r.comp = out; return out; };
function gwPaint() {
  const L = document.getElementById('gwList'); if (!L) return; const rows = GI.rows; const top = L.scrollTop, h = L.clientHeight || 400;
  const a = Math.max(0, Math.floor(top / GW_RH) - 8), b = Math.min(rows.length, Math.ceil((top + h) / GW_RH) + 8);
  let html = '<div class="gwSpace" style="height:' + rows.length * GW_RH + 'px">';
  for (let i = a; i < b; i++) { const r = rows[i]; const inF = !!(app.font && app.font.glyph(r.name)); const c = r.u ? String.fromCodePoint(parseInt(r.u, 16)) : '';
    html += '<div class="gwRow' + (inF ? ' in' : '') + (GI.pick.has(r.name) ? ' sel' : '') + '" data-gw="' + esc(r.name) + '" data-gwi="' + i + '" style="top:' + i * GW_RH + 'px"><span class="gwC">' + esc(/\p{M}/u.test(c) ? '◌' + c : c) + '</span><span class="gwName">' + esc(r.name) + (r.custom ? ' <i class="feaA">custom</i>' : '') + '</span><span>' + (r.u ? 'U+' + r.u : '–') + '</span><span>' + esc(r.cat) + '</span><span>' + esc(r.sub) + '</span><span>' + esc(r.cs) + '</span><span>' + esc(r.sc) + '</span><span class="gwProd" title="Production name">' + esc(r.prod || r.name) + '</span><span class="gwComp" title="Components (from the Unicode decomposition)">' + esc(compsOf(r)) + '</span><span class="gwIn">' + (inF ? 'in font' : '') + '</span></div>'; }
  L.innerHTML = rows.length ? html + '</div>' : '<div class="muted" style="padding:10px">No glyph found.</div>';
}
function gwRender() {
  const q = document.getElementById('gwQ'); if (!q) return; const rows = searchGlyphData(q.value, Infinity);
  if (GI.sortK) { const k = GI.sortK; const v = (r) => (k === 'u' ? (r.u ? parseInt(r.u, 16) : Infinity) : String(r[k] || '\uffff').toLowerCase()); rows.sort((a, b) => { const x = v(a), y = v(b); return (x < y ? -1 : x > y ? 1 : 0) * GI.sortD; }); }
  GI.rows = rows; for (const h of document.querySelectorAll('[data-gwsort]')) { h.classList.toggle('on', h.dataset.gwsort === GI.sortK && (h.textContent !== 'Char' || GI.sortK !== 'u')); h.dataset.dir = GI.sortD > 0 ? 'asc' : 'desc'; }
  const L = document.getElementById('gwList'); L.scrollTop = 0; gwPaint(); gwCount();
}
function gwCount() { const n = document.getElementById('gwN'), s = document.getElementById('gwSel'), add = document.getElementById('gwAdd'); if (n) n.textContent = GI.rows.length + ' glyph' + (GI.rows.length === 1 ? '' : 's'); const k = [...GI.pick].filter((x) => !app.font.glyph(x)).length; if (s) s.textContent = GI.pick.size ? GI.pick.size + ' selected' : ''; if (add) add.disabled = !k; }
export function closeGlyphInfoWin() { const w = document.getElementById('gwWin'); if (w) w.hidden = true; }
export async function glyphInfoWin() {
  let w = document.getElementById('gwWin');
  if (!w) {
    w = document.createElement('div'); w.id = 'gwWin'; w.className = 'projWin gwWin'; w.tabIndex = -1; document.body.appendChild(w);
    w.innerHTML = '<div class="pjHead gwTitle"><b>Glyph Info</b><button class="pbtn" type="button" data-gwclose title="Close (Esc)">×</button></div><div class="gwBody"><div class="gwTop"><input id="gwQ" placeholder="Search name, character or Unicode (e.g. ä, adieresis, 00E4, cyrillic)" spellcheck="false"><span class="muted" id="gwN"></span></div>' +
      '<div class="gwHead">' + [['u', 'Char'], ['name', 'Name'], ['u', 'Unicode'], ['cat', 'Category'], ['sub', 'Subcategory'], ['cs', 'Case'], ['sc', 'Script'], ['prod', 'Production'], ['comp', 'Components']].map(([k, l]) => '<span class="gwSort" data-gwsort="' + k + '" title="Sort">' + l + '</span>').join('') + '<span></span></div><div class="gwList" id="gwList"></div>' +
      '<div class="gwFoot"><button class="pbtn" id="gwCustom" title="Use your own GlyphData.xml (names, Unicodes, categories) – it wins over the built-in data">Custom GlyphData… <span class="muted" id="gwCustomN"></span></button><span class="spacer"></span><span class="muted" id="gwSel"></span><button class="btn primary" id="gwAdd" title="Add the selected glyphs to the font">Add to Font</button></div></div>';
    const L = w.querySelector('#gwList'); L.addEventListener('scroll', () => gwPaint());
    w.querySelector('#gwQ').addEventListener('input', () => { gwRender(); });
    w.addEventListener('mousedown', (e) => { if (e.target.closest('.gwTitle') && !e.target.closest('button')) { const r = w.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = (ev) => { w.style.left = Math.max(0, ev.clientX - dx) + 'px'; w.style.top = Math.max(0, ev.clientY - dy) + 'px'; w.style.transform = 'none'; }; const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); }
      const row = e.target.closest('.gwRow'); if (!row) return; e.preventDefault(); const i = +row.dataset.gwi, n = row.dataset.gw;
      if (e.detail === 2 && !e.ctrlKey && !e.shiftKey) { if (!app.font.glyph(n)) { addGlyphsFrom(n); setTimeout(() => { gwPaint(); gwCount(); }, 50); } return; } /* Doppelklick fügt hinzu (die Zeile wird beim ersten Klick neu gezeichnet, dblclick käme ins Leere) */
      if (e.ctrlKey || e.metaKey) { if (GI.pick.has(n)) GI.pick.delete(n); else GI.pick.add(n); GI.anchor = i; }
      else if (e.shiftKey && GI.anchor >= 0) { GI.pick = new Set(); for (let k = Math.min(GI.anchor, i); k <= Math.max(GI.anchor, i); k++) GI.pick.add(GI.rows[k].name); }
      else { GI.pick = new Set([n]); GI.anchor = i; }
      gwPaint(); gwCount(); w.focus({ preventScroll: true }); });
    w.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeGlyphInfoWin(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && e.target.id !== 'gwQ') { e.preventDefault(); GI.pick = new Set(GI.rows.map((r) => r.name)); gwPaint(); gwCount(); }
      if (e.key === 'Enter' && e.target.id !== 'gwQ') { e.preventDefault(); w.querySelector('#gwAdd').click(); } });
    w.addEventListener('click', (e) => { const t = e.target;
      if (t.closest('[data-gwclose]')) { closeGlyphInfoWin(); return; }
      const h = t.closest('[data-gwsort]'); if (h) { if (GI.sortK === h.dataset.gwsort) GI.sortD = -GI.sortD; else { GI.sortK = h.dataset.gwsort; GI.sortD = 1; } gwRender(); return; }
      if (t.closest('#gwCustom')) { customGlyphDataDlg(); return; }
      if (t.closest('#gwAdd')) { const names = [...GI.pick].filter((x) => !app.font.glyph(x)); if (names.length) { addGlyphsFrom(names.join(' ')); setTimeout(() => { gwPaint(); gwCount(); }, 50); } } });
  }
  w.hidden = false; w.querySelector('#gwCustomN').textContent = customGlyphCount(); gwRender(); const q = w.querySelector('#gwQ'); q.focus(); q.select();
}
if (typeof window !== 'undefined') window.addEventListener('ff-fontloaded', () => { if (document.getElementById('gwWin') && !document.getElementById('gwWin').hidden) { gwPaint(); gwCount(); } });

// ================= Eigene GlyphData =================
export function parseGlyphDataXML(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml'); if (doc.querySelector('parsererror')) throw new Error('The file is not valid XML.');
  const out = []; for (const el of doc.querySelectorAll('glyph')) { const r = {}; for (const k of ['name', 'unicode', 'category', 'subCategory', 'case', 'script', 'production', 'altNames', 'description', 'decompose']) { const v = el.getAttribute(k); if (v) r[k] = v; } if (r.name) out.push(r); }
  if (!out.length) throw new Error('No <glyph name="…"> entries found.'); return out;
}
/* Schrift-Parameter „Ignore custom GlyphData file“: für diese Schrift nur die eingebauten Daten */
const ignoreCustom = () => { const x = ((app.font && app.font.project && app.font.project.customParams) || []).find((c) => c && c.name === 'Ignore custom GlyphData file' && !c.disabled); return !!x && x.value !== false && +x.value !== 0 && x.value !== '0'; };
export function applyCustomGlyphData() { setCustomGlyphData(ignoreCustom() ? [] : app.settings.customGlyphData || []); }
if (typeof window !== 'undefined') window.addEventListener('ff-fontloaded', () => { applyCustomGlyphData(); app.font.reindex && app.font.reindex(); });
export async function customGlyphDataDlg() {
  const cur = app.settings.customGlyphData || [];
  const body = '<p>Your own glyph data, like a GlyphData.xml in Glyphs. Entries here win over the built-in data: names, Unicodes, categories, case, script, and components (decompose).</p>' +
    '<p><b>' + cur.length + '</b> custom entr' + (cur.length === 1 ? 'y' : 'ies') + (cur.length ? ': ' + esc(cur.slice(0, 8).map((r) => r.name).join(', ')) + (cur.length > 8 ? ' …' : '') : '') + '</p>' +
    '<div class="brRow"><button class="pbtn" id="gdImport">Import GlyphData.xml…</button><button class="pbtn" id="gdClear"' + (cur.length ? '' : ' disabled') + '>Remove all</button></div>' +
    '<p class="exLbl">Or type entries (one per line)</p><textarea id="gdText" rows="4" spellcheck="false" placeholder="name=Abreveacute.alt unicode=E000 category=Letter case=upper"></textarea>' +
    '<div class="hint">Format per line: name=… unicode=… category=… subCategory=… case=… script=… decompose=A,brevecomb</div>' +
    '<p class="exLbl">Sidebar groups (Groups.plist)</p><p class="hint">Your own entries for Categories and Languages in the Font View sidebar, from Groups.plist files (keys categories / languages, entries with name and list or subGroup).</p><div class="brRow"><button class="pbtn" id="gdGroups">Import Groups.plist…</button><button class="pbtn" id="gdGroupsClear"' + ((app.settings.sidebarGroups || []).length ? '' : ' disabled') + '>Remove Groups</button><span class="muted">' + esc((app.settings.sidebarGroups || []).map((x) => x.file).join(', ')) + '</span></div>';
  const pr = dialog('Custom GlyphData', body, [{ label: 'Close' }, { label: 'Add Typed Entries', primary: true, value: 'ok' }]);
  $('#gdImport').onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xml'; inp.onchange = async () => { try { const rows = parseGlyphDataXML(await inp.files[0].text()); setRows(mergeRows(cur, rows)); toast(rows.length + ' glyph data entries imported.', 'ok'); $('#dialog').hidden = true; } catch (e) { toast('GlyphData: ' + e.message, 'err'); } }; inp.click(); };
  $('#gdGroups').onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.plist'; inp.onchange = async () => { try { const m = await import('./sidebargroups.js'); await m.importGroupsFile(inp.files[0]); $('#dialog').hidden = true; } catch (e) { toast('Groups.plist: ' + e.message, 'err'); } }; inp.click(); };
  $('#gdGroupsClear').onclick = async () => { const m = await import('./sidebargroups.js'); m.clearGroups(); toast('Sidebar groups removed.', 'ok'); $('#dialog').hidden = true; };
  $('#gdClear').onclick = () => { setRows([]); toast('Custom glyph data removed.', 'ok'); $('#dialog').hidden = true; };
  const r = await pr; if (r !== 'ok') return;
  const rows = String($('#gdText') ? $('#gdText').value : '').split('\n').map((l) => { const o = {}; for (const m of l.matchAll(/(\w+)=("[^"]*"|\S+)/g)) o[m[1]] = m[2].replace(/^"|"$/g, ''); return o; }).filter((o) => o.name);
  if (rows.length) { setRows(mergeRows(cur, rows)); toast(rows.length + ' entr' + (rows.length === 1 ? 'y' : 'ies') + ' added.', 'ok'); }
}
export function mergeRows(cur, add) { const m = new Map(cur.map((r) => [r.name, r])); for (const r of add) m.set(r.name, Object.assign({}, m.get(r.name) || {}, r)); return [...m.values()]; }
export function setRows(rows) { app.settings.customGlyphData = rows; saveSettings(); applyCustomGlyphData(); app.font.reindex && app.font.reindex(); changed('font'); }

// ================= Glyph › Update Glyph Info (Handbuch: Eigenschaften der gewählten Glyphen einschließlich Name neu aus den Glyphendaten) =================
// Unbekannter Name mit Unicode → Name aus den Glyphendaten (z. B. uni00E4 → adieresis); bekannter Name → Unicode aus den Daten;
// eigene Category/Subcategory/Script/Case/Production Name/Writing Direction werden auf die Vorgaben zurückgesetzt (Sort Name nur ohne Häkchen).
export function updateGlyphInfoFor(names) {
  const F = app.font; let renamed = 0, changedN = 0; const out = [];
  for (const nm of names) {
    const g = F.glyph(nm); if (!g) continue; let name = nm; const known = GW.glyphInfo(nm);
    const base = nm.split('.')[0]; const suffix = nm.slice(base.length);
    if (g.unicode != null && (!known || /^(uni[0-9A-F]{4,}|u[0-9A-F]{5,6})$/.test(base))) {
      const nice = GW.glyphNameFor(String.fromCodePoint(g.unicode)) + suffix;
      if (nice !== nm && !/^(uni|u)[0-9A-F]+$/.test(nice.split('.')[0]) && !F.glyph(nice) && renameGlyph(nm, nice) !== false) { name = nice; renamed++; }
    }
    out.push(name);
  }
  editFont('Update Glyph Info', (f) => { for (const nm of out) { const g = f.glyph(nm); if (!g) continue; const info = GW.glyphInfo(nm); let ch = false;
    if (info) { const u = info.unicode != null ? info.unicode : null; if (u !== g.unicode) { g.unicode = u; ch = true; } }
    if (g.extra) { for (const k of ['category', 'subCategory', 'script', 'case', 'productionName', 'direction']) if (g.extra[k] != null) { delete g.extra[k]; ch = true; }
      if (!g.extra.sortNameKeep && g.extra.sortName != null) { delete g.extra.sortName; ch = true; } if (!Object.keys(g.extra).length) delete g.extra; }
    if (ch) changedN++; } });
  changed('font');
  return { renamed, changed: changedN, names: out };
}
window.__ffAddGlyphsText = addGlyphsText;
