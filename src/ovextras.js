// Ductus – Schriftübersicht wie Glyphs: Glyphen kopieren/einfügen (auch zwischen Dateien), Paste Special,
// Copy Glyph Names in mehreren Formaten, Tags pro Glyphe, Markierungen in den Kacheln
import { app, editFont, toast, curTab, hooks } from './app.js';
import { commands, cmdById } from './app.js';
import { replaceCmd } from './extras.js';
import { tileHooks, refresh as refreshFont, renderInfo, isIncompat, CATS, customMatchers, customItems, COLORS, catOf } from './fontview.js';
import { LANGS } from './charsets.js';
import { isExported } from './model.js';
import { keyFor, evalMetric, sideValue } from './metrics.js';
import { filterMatch } from './fontlist.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
const isFont = () => curTab() && curTab().type === 'font';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let clipGlyphs = null; // Fallback, wenn die Zwischenablage nicht lesbar ist

// ---------- Kopieren / Einfügen ----------
function selectedGlyphs() { const sel = app.fontSel; return app.font.glyphs.filter((g) => sel.has(g.name)); }
export function copyGlyphs() {
  const gs = selectedGlyphs(); if (!gs.length) { toast('Select glyphs first.', 'warn'); return; }
  const p = app.font.project;
  const kern = (p.kerning || []).filter((k) => gs.some((g) => k.left === g.name || k.right === g.name)); // Einzelpaare der Glyphen
  const data = { ductusGlyphs: 1, upm: +p.unitsPerEm || 1000, masters: app.font.masters.slice(), master: app.master, glyphs: gs.map(clone), kerning: clone(kern) };
  clipGlyphs = data; try { navigator.clipboard && navigator.clipboard.writeText(JSON.stringify(data)).catch(() => {}); } catch (e) { /* */ }
  toast(gs.length + ' glyph(s) copied.', 'ok');
}
async function readClip() {
  try { const t = navigator.clipboard && (await navigator.clipboard.readText()); const j = t && t.trim().startsWith('{') && JSON.parse(t); if (j && j.ductusGlyphs) return j; } catch (e) { /* */ }
  return clipGlyphs;
}
const nextFree = (f, base) => { for (let i = 1; i < 1000; i++) { const n = base + '.' + String(i).padStart(3, '0'); if (!f.glyph(n)) return n; } return base + '.copy'; };
// Ebene der Quelle für einen Ziel-Master: gleicher Name, sonst gleiche Stelle, sonst die erste
const srcKey = (data, g, m, i) => (g.layers[m] ? m : g.layers[data.masters[i]] ? data.masters[i] : data.masters.find((k) => g.layers[k]) || Object.keys(g.layers)[0]);
function scaleLayer(L, s) {
  if (s === 1) return L; const S = (v) => Math.round(v * s * 100) / 100;
  L.width = S(L.width); for (const P of L.paths || []) for (const q of P.pts) { q.a = q.a.map(S); q.l = q.l.map(S); q.r = q.r.map(S); }
  for (const c of L.components || []) { c.x = S(c.x || 0); c.y = S(c.y || 0); } for (const a of L.anchors || []) { a.x = S(a.x); a.y = S(a.y); }
  return L;
}
// parts: { all, layer, groups, keys, lsb, rsb, width } – was in eine vorhandene Glyphe übernommen wird
function applyInto(f, dst, src, data, parts, scale) {
  const ms = f.masters; const ui = ms.indexOf(app.master);
  ms.forEach((m, i) => {
    if (parts.layer && i !== ui) return;
    const L0 = src.layers[srcKey(data, src, m, i)]; if (!L0) return; const L = scaleLayer(clone(L0), scale); const cur = dst.layers[m] || L;
    if (parts.all || parts.layer) dst.layers[m] = L;
    else { if (parts.width) cur.width = L.width; if (parts.lsb || parts.rsb) { const b = boundsOf(L), bc = boundsOf(cur); if (b && bc) { if (parts.lsb) { const dx = b.xMin - bc.xMin; shiftLayer(cur, dx); cur.width += dx; } if (parts.rsb) cur.width = Math.round(boundsOf(cur).xMax + (L.width - b.xMax)); } } dst.layers[m] = cur; }
    if (parts.keys && L.keys) dst.layers[m].keys = clone(L.keys);
  });
  if (parts.all) { dst.unicode = dst.unicode ?? src.unicode; if (src.extra) dst.extra = clone(src.extra); if (src.export === false) dst.export = false; else delete dst.export; }
  if (parts.all || parts.groups) { dst.leftGroup = src.leftGroup || ''; dst.rightGroup = src.rightGroup || ''; }
  if (parts.all || parts.keys) dst.keys = clone(src.keys || {});
}
function boundsOf(L) { let x0 = Infinity, x1 = -Infinity; for (const P of L.paths || []) for (const q of P.pts) { x0 = Math.min(x0, q.a[0]); x1 = Math.max(x1, q.a[0]); } return isFinite(x0) ? { xMin: x0, xMax: x1 } : null; }
function shiftLayer(L, dx) { for (const P of L.paths || []) for (const q of P.pts) { q.a[0] += dx; q.l[0] += dx; q.r[0] += dx; } for (const c of L.components || []) c.x = (c.x || 0) + dx; for (const a of L.anchors || []) a.x += dx; }

// Normales Einfügen: neue Glyphen, Doppelte bekommen .001; Komponenten zeigen auf die neuen Namen
export async function pasteGlyphs(mode = 'new', parts = { all: true }) {
  const data = await readClip(); if (!data || !data.glyphs || !data.glyphs.length) { toast('No glyphs on the clipboard. Copy glyphs in the font view first.', 'warn'); return false; }
  const scale = (+app.font.project.unitsPerEm || 1000) / (data.upm || 1000);
  const sel = selectedGlyphs(); let n = 0; const added = [];
  editFont(mode === 'new' ? 'Paste Glyphs' : 'Paste Special', (f) => {
    if (mode === 'new') {
      const ren = new Map(); for (const g of data.glyphs) ren.set(g.name, f.glyph(g.name) ? nextFree(f, g.name) : g.name);
      for (const g0 of data.glyphs) { const g = f.addGlyph(ren.get(g0.name)); const keepU = !f.glyphs.some((x) => x !== g && x.unicode != null && x.unicode === g0.unicode);
        applyInto(f, g, g0, data, { all: true }, scale); g.unicode = keepU ? g0.unicode ?? null : null;
        for (const m in g.layers) for (const c of g.layers[m].components || []) if (ren.has(c.ref)) c.ref = ren.get(c.ref);
        added.push(g.name); n++; }
      const p = f.project; for (const k of data.kerning || []) { const l = ren.get(k.left) || k.left, r = ren.get(k.right) || k.right; if (!(p.kerning || []).some((x) => x.left === l && x.right === r)) (p.kerning = p.kerning || []).push({ ...clone(k), left: l, right: r, value: Math.round((k.value || 0) * scale) }); }
    } else if (mode === 'same') {
      for (const g0 of data.glyphs) { const g = f.glyph(g0.name) || f.addGlyph(g0.name); applyInto(f, g, g0, data, parts, scale); added.push(g.name); n++; }
    } else if (mode === 'selected') {
      sel.forEach((gs, i) => { const g0 = data.glyphs[i % data.glyphs.length]; const g = f.glyph(gs.name); if (g) { applyInto(f, g, g0, data, parts, scale); added.push(g.name); n++; } });
    } else if (mode === 'components') {
      for (const gs of sel) { const g = f.glyph(gs.name); if (!g) continue; const ms = parts.allMasters ? f.masters : [app.master]; /* Handbuch: „All Masters“ fügt auf allen Mastern ein */
        for (const m of ms) { const L = g.layers[m]; if (!L) continue; let x = 0; for (const g0 of data.glyphs) { if (!f.glyph(g0.name)) continue; L.components.push({ ref: g0.name, x, y: 0 }); const R = f.glyph(g0.name).layers[m]; x += R ? R.width : 0; } }
        added.push(g.name); n++; }
    }
  });
  if (mode === 'new') { app.fontSel = new Set(added); }
  refreshFont(); renderInfo(true);
  toast(n ? n + ' glyph(s) ' + (mode === 'new' ? 'pasted' : 'updated') + '.' : 'Nothing pasted.', n ? 'ok' : 'warn');
  return n > 0;
}
export async function pasteSpecialDlg() {
  const { dialog } = await import('./main.js');
  const data = await readClip(); if (!data || !data.glyphs) { toast('No glyphs on the clipboard. Copy glyphs in the font view first.', 'warn'); return; }
  const r = dialog('Paste Special', '<p>' + data.glyphs.length + ' glyph(s) on the clipboard: ' + esc(data.glyphs.slice(0, 8).map((g) => g.name).join(' ')) + (data.glyphs.length > 8 ? ' …' : '') + '</p>' +
    '<div class="psModes"><label class="chk"><input type="radio" name="psMode" value="same" checked> Glyphs With Same Name</label><label class="chk"><input type="radio" name="psMode" value="selected"> Selected Glyphs (' + app.fontSel.size + ')</label><label class="chk"><input type="radio" name="psMode" value="components"> As Components (into the selected glyphs)</label><label class="chk sub"><input type="checkbox" id="psAllM"> All Masters</label></div>' +
    '<div class="feaHead">What to paste</div><div class="psParts"><label class="chk"><input type="radio" name="psWhat" value="all" checked> All Data</label><label class="chk"><input type="radio" name="psWhat" value="layer"> Active Layer only</label><label class="chk"><input type="radio" name="psWhat" value="some"> Only:</label>' +
    '<label class="chk sub"><input type="checkbox" id="psGroups"> Kerning Groups</label><label class="chk sub"><input type="checkbox" id="psKeys"> Metric Keys</label><label class="chk sub"><input type="checkbox" id="psLsb"> LSB</label><label class="chk sub"><input type="checkbox" id="psRsb"> RSB</label><label class="chk sub"><input type="checkbox" id="psWidth"> Width</label></div>',
  [{ label: 'Cancel' }, { label: 'Paste', primary: true, value: 'ok' }]);
  const get = () => { const q = (s) => document.querySelector(s); const mode = (q('[name="psMode"]:checked') || {}).value || 'same'; const what = (q('[name="psWhat"]:checked') || {}).value || 'all';
    const parts = what === 'all' ? { all: true } : what === 'layer' ? { layer: true } : { groups: q('#psGroups').checked, keys: q('#psKeys').checked, lsb: q('#psLsb').checked, rsb: q('#psRsb').checked, width: q('#psWidth').checked }; parts.allMasters = !!(q('#psAllM') || {}).checked; return { mode, parts }; };
  if ((await r) !== 'ok') return; const v = get(); return pasteGlyphs(v.mode, v.parts);
}

// ---------- Copy Glyph Names ----------
const FORMATS = [['space', 'Space Separated', (ns) => ns.join(' ')], ['lines', 'One per Line', (ns) => ns.join('\n')], ['comma', 'Comma Separated', (ns) => ns.join(', ') + ','], ['slash', 'Slashed', (ns) => ns.map((n) => '/' + n).join('')], ['python', 'Python List', (ns) => ns.map((n) => '"' + n + '",').join('\n')], ['unicodes', 'Unicodes', (ns) => ns.map((n) => { /* Handbuch: eine Zeile je Glyphe, ohne Unicode „- # name“, mehrere mit Komma */ const g = app.font.glyph(n); const hx = (u) => u.toString(16).toUpperCase().padStart(4, '0');
    const us = g && g.unicode != null ? [].concat(g.unicode) : []; for (const v of (g && g.moreUnicodes) || []) if (!us.includes(v)) us.push(v); /* mehrere Unicodes je Glyphe */
    return us.length ? us.map(hx).join(', ') : '- # ' + n; }).join('\n')]];
export function copyNamesAs(fmt) { const names = selectedGlyphs().map((g) => g.name); if (!names.length) { toast('Select glyphs first.', 'warn'); return ''; } const F = FORMATS.find((x) => x[0] === fmt) || FORMATS[3]; const s = F[2](names); try { navigator.clipboard && navigator.clipboard.writeText(s).catch(() => {}); } catch (e) { /* */ } app.lastCopiedNames = s; toast('Copied: ' + s.slice(0, 60).replace(/\n/g, ' '), 'ok'); return s; }

// ---------- Tags ----------
export const tagsOf = (g) => { const t = g && g.extra && g.extra.tags; return Array.isArray(t) ? t.map(String) : t ? String(t).split(/\s*,\s*/).filter(Boolean) : []; };
export function setTags(names, tags, mode = 'set') {
  editFont('Tags', (f) => { for (const n of names) { const g = f.glyph(n); if (!g) continue; let cur = tagsOf(g);
    cur = mode === 'add' ? [...new Set(cur.concat(tags))] : mode === 'remove' ? cur.filter((t) => !tags.includes(t)) : [...new Set(tags)];
    cur.sort(); if (cur.length) g.extra = { ...(g.extra || {}), tags: cur }; else if (g.extra) { delete g.extra.tags; if (!Object.keys(g.extra).length) delete g.extra; } } });
  renderInfo(true);
}
export const allTags = () => [...new Set(app.font.glyphs.flatMap(tagsOf))].sort();

// ---------- Markierungen in den Kacheln ----------
const CUSTOM_KEYS = ['category', 'subCategory', 'script', 'productionName', 'case', 'direction', 'sortName', 'sortNameKeep'];
function customProps(g) { const X = g.extra || {}; return CUSTOM_KEYS.some((k) => X[k] != null && X[k] !== ''); }
function tileMarks(ctx, g, r, cell, sel) {
  if (g.missing) return;
  /* Unicode-Anzeiger unten rechts neben dem Namen */
  if (g.unicode != null && cell >= 40) { const ux = r.x + r.w - 7, uy = r.y + r.h - 9;
    if (isCJK(g.unicode)) { /* Handbuch: CJK-Zellen zeigen statt des Indikators das Zeichen klein in der Systemschrift */ ctx.save(); ctx.font = '10px system-ui, "Microsoft YaHei", "Yu Gothic", "Malgun Gothic", sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#7d8fae'; ctx.fillText(String.fromCodePoint(g.unicode), r.x + r.w - 3, r.y + r.h - 3); ctx.restore(); }
    else if (app.settings.cellUnicode && cell >= 48) { /* Z8: voller Wert unten rechts statt des Kästchens */ ctx.save(); ctx.font = '9px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#6b7fa8'; ctx.fillText(g.unicode.toString(16).toUpperCase().padStart(4, '0'), r.x + r.w - 3, r.y + r.h - 2); ctx.restore(); }
    else { ctx.strokeStyle = '#9fb0cf'; ctx.lineWidth = 1; ctx.strokeRect(ux - 2.5, uy - 2.5, 5, 5); } }
  /* schwarzes i: eigene Glyph-Eigenschaften (Kategorie, Produktionsname …) weichen von der Datenbank ab */
  { if (customProps(g)) { const ix = r.x + 8, iy = r.y + r.h - 26; ctx.fillStyle = '#1d2433'; ctx.beginPath(); ctx.arc(ix, iy, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 7px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('i', ix, iy + 0.5); } }
  const x1 = r.x + r.w - 4; let y = r.y + 4;
  const dot = (color, title) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x1 - 3, y + 3, 3, 0, Math.PI * 2); ctx.fill(); y += 9; };
  // Notiz: kleines Blatt-Symbol
  /* Handbuch: gelbe Notiz = Anmerkung auf der aktiven Master-Ebene (dazu weiterhin die Glyph-Notiz); schwarzes „i“ = eigene Glyph-Eigenschaften */
  /* Z2: gelb = Anmerkung auf der aktiven Master-Ebene; bloße Glyph-Notiz = hellgraues Blatt */ const LA = g.layers && g.layers[app.master]; const anno = !!(LA && LA.annotations && LA.annotations.length); if (anno || (g.extra && g.extra.note)) { ctx.fillStyle = anno ? '#e8c547' : '#d5dce8'; ctx.fillRect(x1 - 7, y, 7, 7); ctx.fillStyle = anno ? '#b9962a' : '#9aa6ba'; ctx.beginPath(); ctx.moveTo(x1 - 2, y); ctx.lineTo(x1, y); ctx.lineTo(x1, y + 2); ctx.closePath(); ctx.fill(); y += 10; }
  // Metrik-Schlüssel passen nicht (Glyphs: rot) bzw. verwaist (türkis)
  // Metrik-Schlüssel passen nicht mehr: kleines blaues Warndreieck (wie Glyphs); verwaister Schlüssel: türkis
  const st = metricState(g); if (st === 'orphan') dot('#1fb5b0'); /* veraltet: Warndreieck oben rechts zeichnet fontview.js */
  // Master nicht kompatibel
  /* nicht kompatibel: rote Ecke oben links zeichnet fontview.js (Handbuch) */
  // Tags: kleines Etikett links oben
  /* Unicode-Wert oben links (Einstellung „Display Unicode value“) */
  let ty = r.y + 4; /* Unicode-Wert steht jetzt unten rechts (Z8) */
  const tg = tagsOf(g); if (tg.length && cell >= 60) { ctx.font = '9px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; const t = tg[0] + (tg.length > 1 ? ' +' + (tg.length - 1) : ''); const w = Math.min(ctx.measureText(t).width + 6, r.w / 2); ctx.fillStyle = '#e3ecfb'; ctx.fillRect(r.x + 4, ty, w, 12); ctx.fillStyle = '#1f4fa8'; ctx.save(); ctx.beginPath(); ctx.rect(r.x + 4, ty, w, 12); ctx.clip(); ctx.fillText(t, r.x + 7, ty + 1.5); ctx.restore(); }
  // Export aus: gestrichelter Ring wie ein „Verbot“-Zeichen unten rechts
  if (!isExported(g)) { const cx = r.x + r.w - 9, cy = r.y + cell - 9; ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.moveTo(cx - 3.2, cy + 3.2); ctx.lineTo(cx + 3.2, cy - 3.2); ctx.stroke(); }
}
let metricCache = { rev: -1, m: null, map: new Map() };
function metricState(g) {
  const f = app.font; if (metricCache.rev !== f.rev || metricCache.m !== app.master) metricCache = { rev: f.rev, m: app.master, map: new Map() };
  if (metricCache.map.has(g.name)) return metricCache.map.get(g.name);
  let st = null;
  for (const k of ['lsb', 'rsb', 'width']) { const kf = keyFor(f, g.name, app.master, k); if (!kf) continue; const key = String(kf.key); const r = evalMetric(f, g.name, app.master, k, key.startsWith('=') ? key : '=' + key);
    if (!r || isNaN(r.value)) { st = 'orphan'; break; } const cur = sideValue(f, g.name, app.master, k); if (!isNaN(cur) && Math.abs(r.value - cur) > 0.5) st = 'stale'; }
  metricCache.map.set(g.name, st); return st;
}

// Handbuch: Kategorie/Unterkategorie mit fehlenden Glyphen zeigt einen grauen Badge vorhanden/gesamt.
// Erwartet werden die Glyphen der Sprach-Untergruppen, die die Schrift schon mindestens zur Hälfte abdeckt.
const isCJK = (u) => (u >= 0x2E80 && u <= 0x2FDF) || (u >= 0x3000 && u <= 0x30FF) || (u >= 0x3100 && u <= 0x31FF) || (u >= 0x3400 && u <= 0x4DBF) || (u >= 0x4E00 && u <= 0x9FFF) || (u >= 0xAC00 && u <= 0xD7AF) || (u >= 0x1100 && u <= 0x11FF) || (u >= 0xF900 && u <= 0xFAFF) || (u >= 0x20000 && u <= 0x3134F);
export { isCJK };
let expCache = { key: '', miss: [] };
function expectedMissing() {
  const F = app.font; if (!F) return []; const key = F.rev + '|' + F.glyphs.length; if (expCache.key === key) return expCache.miss;
  const miss = new Map();
  for (const L of LANGS) for (const sb of L.sub || []) { const chars = [...(sb.chars || '')]; if (!chars.length) continue; let have = 0; const lack = [];
    for (const ch of chars) { const n = F.glyphForChar(ch); if (F.glyph(n)) have++; else lack.push([n, ch.codePointAt(0)]); }
    if (have >= chars.length / 2) for (const [n, u] of lack) if (!miss.has(n)) miss.set(n, { name: n, unicode: u, layers: {}, missing: true }); }
  expCache = { key, miss: [...miss.values()] }; return expCache.miss;
}
function catItems(id) { const F = app.font; const match = (g) => { const c = catOf(g); return c === id || c.startsWith(id + '/'); };
  return F.glyphs.filter(match).concat(expectedMissing().filter(match)); }
export function initOverviewExtras() {
  for (const c of CATS) if (!c.group && !c.userGroup && c.id !== 'all') { customItems.set(c.id, () => catItems(c.id)); for (const sb of c.sub || []) customItems.set(sb.id, () => catItems(sb.id)); }
  // Strg+C / Strg+V in der Übersicht: ganze Glyphen
  const oc = cmdById.get('copy'), op = cmdById.get('paste');
  { const ox = cmdById.get('cut'); if (ox) replaceCmd('cut', 'Edit', 'Cut', 'Ctrl+X', () => { if (!isFont()) return ox.run(); copyGlyphs(); const ns = [...app.fontSel]; const used = app.font.glyphs.some((g) => !ns.includes(g.name) && Object.values(g.layers).some((L) => (L.components || []).some((c) => ns.includes(c.ref))));
      if (used) { const d = cmdById.get('deleteGlyphs'); if (d) d.run(); return; } editFont('Cut', (f) => { for (const n of ns) f.removeGlyph(n); }); app.fontSel = new Set(); refreshFont(); }, { enabled: () => (isFont() ? app.fontSel.size > 0 : !ox.enabled || ox.enabled()) }); } /* Übersicht: Glyphen ausschneiden */
  if (oc) replaceCmd('copy', 'Edit', 'Copy', 'Ctrl+C', () => (isFont() ? copyGlyphs() : oc.run()), { enabled: () => (isFont() ? app.fontSel.size > 0 : !oc.enabled || oc.enabled()) });
  if (op) replaceCmd('paste', 'Edit', 'Paste', 'Ctrl+V', () => (isFont() ? pasteGlyphs('new') : op.run()), { enabled: () => (isFont() ? true : !op.enabled || op.enabled()) });
  replaceCmd('pasteSpecial', 'Edit', 'Paste Special…', 'Ctrl+Alt+V', /* Glyphs ⌘⌥V; in der Edit-Ansicht bleibt Strg+Alt+V = Flip Vertically */ pasteSpecialDlg, { enabled: () => isFont(), syn: 'paste glyphs same name components other file' });
  { const i = commands.findIndex((c) => c.id === 'pasteSpecial'); if (i > 0) commands.unshift(commands.splice(i, 1)[0]); } /* in der Übersicht gewinnt Paste Special vor Flip Vertically (Palette) */
  for (const [id, label, fn] of FORMATS) replaceCmd('copyNames:' + id, '', label, '', () => copyNamesAs(id), { enabled: () => app.fontSel.size > 0 });
  replaceCmd('copyNames', 'Glyph', 'Copy Glyph Names', '', () => copyNamesAs('slash'), { enabled: () => app.fontSel.size > 0, syn: 'names list python comma unicodes' });
  replaceCmd('editTags', 'Glyph', 'Tags…', '', tagsDlg, { enabled: () => isFont() && app.fontSel.size > 0, syn: 'tag label keyword' });
  hooks.ctx.push((d, ids) => (d.where === 'font' && d.glyph ? ids.flatMap((x) => (x === 'copyNames' ? [{ sub: 'Copy Glyph Names', items: FORMATS.map((F) => 'copyNames:' + F[0]) }, ...(allTags().length ? [{ sub: 'Tags', items: () => tagItems() }] : [])] /* Handbuch: ohne Tags in der Schrift kein Tags-Menü */ : [x])).concat(['-', 'copy', 'paste', 'pasteSpecial']) : ids));
  /* „+“ unten links wie Glyphs: legt sofort eine leere Glyphe „newGlyph“ an (Alt-Klick: Add Glyphs-Dialog) */
  { const pb = document.querySelector('.bottombar [data-cmd="addGlyphs"]'); if (pb) { pb.title = 'Add a new glyph (Alt-click: Add Glyphs…)'; pb.addEventListener('click', (e) => { if (e.altKey) return; e.stopImmediatePropagation(); e.stopPropagation(); newGlyphNow(); }, true); } }
  /* Aufklapp-Knopf ganz unten links: Inspector (Glyph-Info) ein/aus, wie Glyphs */
  { const side = document.getElementById('fontSide'); if (side && !document.getElementById('giToggle')) { const b = document.createElement('button'); b.id = 'giToggle'; b.className = 'giToggle'; b.title = 'Show or hide the glyph info (Ctrl+Shift+I)';
      const upd = () => { const on = app.settings.fontInfoPanel !== false; b.innerHTML = '<svg viewBox="0 0 12 12" width="10" height="10"><path d="' + (on ? 'M2 4 L6 8 L10 4' : 'M2 8 L6 4 L10 8') + '" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'; b.classList.toggle('on', on); };
      b.onclick = () => { const R = window.__ff && window.__ff.runCmd; if (R) R('toggleInfo'); upd(); }; side.appendChild(b); upd(); window.addEventListener('ff-fontsel', upd); } }
  tileHooks.push(tileMarks); if (typeof window !== 'undefined') window.__ffOv = { tileMarks, customProps };
  // Seitenleiste wie Glyphs: „Incompatible Masters“ immer, dazu „Metrics out of sync“ mit Zähler
  { const ic = CATS.find((c) => c.id === 'incompat'); if (ic) ic.hideEmpty = false;
    if (!CATS.some((c) => c.id === 'metricsync')) { const at = CATS.findIndex((c) => c.id === 'incompat'); CATS.splice(at + 1, 0, { id: 'metricsync', label: 'Metrics out of sync', group: 'Filters', hideEmpty: false }); }
    customMatchers.set('metricsync', (g) => { const s = metricState(g); return s === 'stale' || s === 'orphan'; }); }
  // Master-Parameter und Number Values einer Ein-Master-Datei an den Master hängen (Schriftinfo zeigt sie dort)
  const migrate = () => { const p = app.font && app.font.project; if (!p || !p.masters) return; for (const m of p.masters) { const cp = (p.masterParams || {})[m.name]; if (cp && !m.customParams) m.customParams = cp; const nv = (p.masterNumberValues || {})[m.name]; if (nv && !m.numberValues) m.numberValues = nv; const ev = (p.masterExtraMetricValues || {})[m.name]; if (ev && !m.extraMetricValues) m.extraMetricValues = ev; } delete p.masterParams; delete p.masterNumberValues; delete p.masterExtraMetricValues; };
  migrate(); window.addEventListener('ff-fontloaded', migrate);
  window.__ffov = { copyGlyphs, pasteGlyphs, copyNamesAs, setTags, tagsOf, filterMatch, metricState };
}
function tagItems() {
  const sel = [...app.fontSel]; const gs = sel.map((n) => app.font.glyph(n)).filter(Boolean); const tags = allTags();
  return tags.map((t) => ({ label: t, checked: gs.length && gs.every((g) => tagsOf(g).includes(t)) ? true : gs.some((g) => tagsOf(g).includes(t)) ? '–' : false /* Strich = nur ein Teil der Auswahl */, run: () => setTags(sel, [t], gs.every((g) => tagsOf(g).includes(t)) ? 'remove' : 'add') })).concat(tags.length ? ['-'] : [], ['editTags']);
}
async function tagsDlg() {
  const { dialog } = await import('./main.js'); const sel = [...app.fontSel]; const gs = sel.map((n) => app.font.glyph(n)).filter(Boolean);
  const common = allTags().filter((t) => gs.every((g) => tagsOf(g).includes(t)));
  const r = await dialog('Tags', '<p>Tags of ' + (gs.length === 1 ? '“' + esc(gs[0].name) + '”' : gs.length + ' glyphs') + ', separated by commas or spaces. Existing: ' + (allTags().map(esc).join(', ') || '–') + '</p><input id="tagIn" value="' + esc(common.join(', ')) + '" spellcheck="false">', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const v = (document.getElementById('tagIn') || {}).value || ''; const tags = v.split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
  if (gs.length === 1) setTags(sel, tags, 'set'); else { setTags(sel, common.filter((t) => !tags.includes(t)), 'remove'); setTags(sel, tags, 'add'); }
}
export function newGlyphNow() {
  let n = 'newGlyph', k = 0; while (app.font.glyph(n)) n = 'newGlyph.' + String(++k).padStart(3, '0');
  editFont('New Glyph', (f) => { f.addGlyph(n); }); app.fontSel = new Set([n]); refreshFont(); toast('Glyph “' + n + '” added.', 'ok', 1500); return n;
}
