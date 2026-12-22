import { ZONE_KEYS, zonesOf } from './glyphsio.js';
// Ductus – Schriftinfo (Strg+I): Schrift, Master, Exporte, Features, Sonstiges
import { isDirty } from './app.js';
import { app, changed, editFont, toast, snapshotFont, recordFont } from './app.js';
import { clone } from './model.js';
import { compileFeatures } from '../engine/otlayout.js';
import * as GW from '../engine/fontbuilder.js';
import { EXPORT_PARAMS } from '../engine/exportparams.js';
import { IMPORT_PARAMS, pickImportFile, refreshPaths } from './importfont.js';
import { MORE_PARAMS } from '../engine/moreparams.js';
import { setExt, recomputeAxisMappings } from './axismap.js';
import { feaVariants } from '../engine/feapre.js';
import { enhanceFeaEditor } from './feaeditor.js';
import { tokenContext } from './featokens.js';
import { featuresPage as featuresPage2, featuresClick, featuresInput, fea, showNoteBar, featureAtLine, markSide, fixFor, applyFix, feaView, setView, viewSet, viewText, viewLine0, viewTag, refreshSide } from './featurespage.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let page = 'font', before = null, root = null, selM = 0, selI = 0, cpPick = null, cpSel = null;
const multi2 = { m: new Set(), i: new Set() }; /* Mehrfachauswahl in den Listen Masters/Exports (Strg/Umschalt-Klick) */
const PAGES = [['font', 'Font'], ['masters', 'Masters'], ['instances', 'Exports'], ['features', 'Features'], ['other', 'Other'], ['notes', 'Notes']];

export function openFontInfo(p) {
  /* Handbuch: Font Info ist ein eigenes Fenster – Arbeiten dahinter geht weiter, Klick daneben schließt nicht */
  root = document.getElementById('fiSheet'); if (!root) { root = document.createElement('div'); root.id = 'fiSheet'; root.hidden = true; document.body.appendChild(root); bindFiWindow(root); }
  if (!root.hidden) { if (p && p !== page) { page = p; render(); } root.querySelector('.shBox')?.focus(); return; }
  before = snapshotFont(); if (p) page = p; multi2.m.clear(); multi2.i.clear(); fiActive = true;
  fiHist.undo = []; fiHist.redo = []; fiHist.last = JSON.stringify(app.font.project);
  if (!root._hist) { root._hist = true; root.addEventListener('change', () => setTimeout(fiCheckpoint, 0)); root.addEventListener('click', () => setTimeout(fiCheckpoint, 0)); }
  selM = Math.max(0, app.font.project.masters.findIndex((m) => m.name === app.master));
  root.hidden = false; cpPick = null; render();
  root.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { if (cpPick) { cpPick = null; render(); return; } close(); } 
    if (e.ctrlKey && e.key === 'Tab') { e.preventDefault(); const i = PAGES.findIndex((x) => x[0] === page); page = PAGES[(i + (e.shiftKey ? -1 : 1) + PAGES.length) % PAGES.length][0]; render(); } };
  root.querySelector('.shClose').focus();
  /* Kürzel bei offenem Blatt wie im Font-Info-Fenster von Glyphs: nichts geht an die Schrift dahinter */
  if (!openFontInfo.guard) { openFontInfo.guard = (e) => { if (!root || root.hidden) return; if (!fiActive && !root.contains(e.target) && !root.contains(document.activeElement)) return; /* zuletzt ins Hauptfenster geklickt: Kürzel gehen an die Schrift */ const inField = e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && root.contains(e.target); const ctl = e.ctrlKey || e.metaKey; const k = (e.key || '').toLowerCase();
      if (document.getElementById('dialog') && !document.getElementById('dialog').hidden) return; /* Dialog über dem Blatt bedient sich selbst */
      if (e.key === 'Escape' && e.target.closest && e.target.closest('.feaFind')) return; /* Suchleiste schließt sich selbst */
      if (e.key === 'Escape' && [...document.querySelectorAll('.feaAc, #feaSnipMenu, .feaPop, .pop')].some((x) => !x.hidden && x.offsetParent !== null)) return; /* offene Vorschläge/Menüs schließen zuerst */
      if (e.key === 'Escape') { const mn = [...root.querySelectorAll('.fiMenu')].find((x) => x.offsetParent !== null); if (mn) { e.preventDefault(); e.stopImmediatePropagation(); const t = mn.classList.contains('ppMenu') && root.querySelector('[data-fpp="menu"]'); if (t) t.click(); else { cpPick = null; render(); } return; } } /* Plattform: Esc schließt erst das offene „+“-Menü */
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (cpPick) { cpPick = null; render(); return; } close(); return; }
      if (!ctl && (e.key === 'Backspace' || e.key === 'Delete') && !inField && page === 'features' && root.contains(e.target) && e.target.closest && e.target.closest('.fiSide')) { const b = root.querySelector('[data-fea-del]:not([disabled])'); if (b) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); return; } } /* Entf löscht gewählte Feature-Einträge */
      if (!ctl && (e.key === 'Backspace' || e.key === 'Delete') && !inField && cpRowSel.size && root.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); deleteCpRows(); return; }
      if (!ctl) { if (!root.contains(e.target) && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) && !(e.target.closest && e.target.closest('[id$="Menu"], .pop, #feaPop'))) { e.stopImmediatePropagation(); } return; }
      if (k === 's') { e.preventDefault(); e.stopImmediatePropagation(); const R = window.__ff && window.__ff.runCmd; if (R) R('save'); return; }
      if (k === 'w') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
      if (e.key === 'Tab') return; /* Reiterwechsel (root.onkeydown) */
      if ((e.key === 'Backspace' || e.key === 'Delete') && !inField && cpRowSel.size) { e.preventDefault(); e.stopImmediatePropagation(); deleteCpRows(); return; }
      if ((e.key === 'Backspace' || e.key === 'Delete') && !inField) { e.preventDefault(); e.stopImmediatePropagation(); const b = root.querySelector(page === 'masters' ? '[data-del-m]' : page === 'instances' ? '[data-del-i]' : '.cpDesc [data-cp-del], [data-cp-del].sel'); if (b) b.click(); return; }
      if ((k === 'c' || k === 'v') && !inField) { e.preventDefault(); e.stopImmediatePropagation(); copyPasteRows(k); return; }
      if (k === 'a' && !inField && root.contains(e.target)) return; /* Strg+A in Master-/Instanzliste: die Liste wählt alle (root fängt es ab) */
      if (inField && k === 'f' && e.target.id === 'feaCode') return; /* Suche im Feature-Code */
      if (!inField && (k === 'z' || k === 'y')) { e.preventDefault(); e.stopImmediatePropagation(); fiUndo(k === 'y' || e.shiftKey); return; }
      if (inField && ['a', 'c', 'v', 'x', 'z', 'y'].includes(k)) { e.stopPropagation(); return; } /* Feld-Bearbeitung bleibt im Feld */
      e.preventDefault(); e.stopImmediatePropagation(); };
    document.addEventListener('keydown', openFontInfo.guard, true); }
}
/* Strg+C / Strg+V: Exporte (Seite Exports) bzw. Custom Parameters der aktuellen Ebene als Zeilen kopieren und einfügen */
let fiClip = null;
function copyPasteRows(k) {
  const p = app.font.project;
  if (page === 'instances' && !cpRowSel.size && !(k === 'v' && fiClip && fiClip.kind === 'cp')) {
    if (k === 'c') { const idx = multi2.i.size ? [...multi2.i].sort((a, b) => a - b) : [selI]; fiClip = { kind: 'inst', rows: idx.map((i) => JSON.parse(JSON.stringify(p.instances[i]))).filter(Boolean) }; toast(fiClip.rows.length + ' export(s) copied.', 'ok', 1200); }
    else if (fiClip && fiClip.kind === 'inst') { const names = new Set(p.instances.map((x) => x.name)); for (const r of fiClip.rows) { const c = JSON.parse(JSON.stringify(r)); let n = c.name, k2 = 1; while (names.has(n)) n = c.name + ' ' + ++k2; c.name = n; names.add(n); p.instances.push(c); } selI = p.instances.length - 1; multi2.i.clear(); render(); toast(fiClip.rows.length + ' export(s) pasted.', 'ok', 1200); }
    return; }
  const o = cpOwner(p); if (!o) return;
  /* Glyphs: Strg+C kopiert die gewählten Zeilen (ohne Wahl alle), auch in eine andere Schrift einfügbar */
  if (k === 'c') { const all = cpRows(p); const pick = cpRowSel.size ? all.filter((r, i) => cpRowSel.has(i)) : all; fiClip = { kind: 'cp', rows: pick.map((r) => ({ name: r.n, value: JSON.parse(JSON.stringify(r.v ?? '')), ...(r.off ? { disabled: true } : {}) })) }; try { navigator.clipboard.writeText(JSON.stringify(fiClip.rows)); } catch (e) { /* */ } toast(fiClip.rows.length + ' parameter(s) copied.', 'ok', 1200); }
  else if (fiClip && fiClip.kind === 'cp' && fiClip.rows.length) { pasteCpRows(p, o, fiClip.rows); }
  else if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then((t) => { let r = null; try { r = JSON.parse(t); } catch (e) { return; } if (Array.isArray(r) && r.every((x) => x && typeof x.name === 'string')) pasteCpRows(p, o, r); }).catch(() => {});
}
/* Einfügen: gleichnamiger Parameter wird ersetzt statt verdoppelt; eingefügte Zeilen sind danach gewählt */
function pasteCpRows(p, o, rows) {
  const names = [];
  for (const r of rows) { const c = cpOf(r.name); const v = JSON.parse(JSON.stringify(r.value));
    if (cpKnown(c)) { c.set(o, v); names.push(r.name); continue; }
    const L = (o.customParams = o.customParams || []); const j = L.findIndex((x) => x.name === r.name); const e = { name: r.name, value: v, ...(r.disabled ? { disabled: true } : {}) }; if (j >= 0) L[j] = e; else L.push(e); names.push(r.name); }
  cpRowSel.clear(); cpRows(p).forEach((r, i) => { if (names.includes(r.n)) cpRowSel.add(i); }); render(); root.querySelector('.fiTable.cp .fiTr.sel')?.focus(); toast(rows.length + ' parameter(s) pasted.', 'ok', 1200);
}
function deleteCpRows() {
  const p = P(); const o = cpOwner(p); const rows = cpRows(p).filter((r, i) => cpRowSel.has(i));
  const idx = rows.filter((r) => r.idx != null).map((r) => r.idx).sort((a, b) => b - a); for (const i of idx) o.customParams.splice(i, 1); if (o.customParams && !o.customParams.length) delete o.customParams;
  for (const r of rows) if (r.idx == null) { const c = cpOf(r.n); if (cpKnown(c) && c.del) c.del(o); }
  cpRowSel.clear(); render();
}
function syncVer() { const m = /^\s*(\d+)(?:\.(\d+))?/.exec(String(P().version || '1.000')) || [0, '1', '0']; const a = root.querySelector('[data-ver="maj"]'), b = root.querySelector('[data-ver="min"]'); if (a) a.value = m[1]; if (b) b.value = String(+(m[2] || 0)).padStart(3, '0'); }
/* Erstellungsdatum um Tage verschieben (Format wie Glyphs: „2026-07-17 03:14:15 +0000“) */
export function stepDate(v, d) { const m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::(\d\d))?)?/.exec(String(v || '')); const t = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : Date.now(); return new Date(t + d * 86400000).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' +0000'); }
/* Version wie Glyphs (Major.Minor, Minor dreistellig) um eine Nebenversion weiterzählen */
export function stepVersion(v, d) { const m = /^\s*(\d+)(?:\.(\d+))?/.exec(String(v || '1.000')) || [0, '1', '0']; let maj = +m[1], min = +(m[2] || 0) + d; if (min > 999) { maj++; min = 0; } if (min < 0) { if (maj > 0) { maj--; min = 999; } else min = 0; } return maj + '.' + String(min).padStart(3, '0'); }
function pickMulti(set, i, cur, e) {
  if (e && (e.ctrlKey || e.metaKey)) { if (!set.size) set.add(cur); if (set.has(i) && set.size > 1) { set.delete(i); return i === cur ? [...set][0] : cur; } set.add(i); return i; }
  if (e && e.shiftKey) { set.clear(); for (let k = Math.min(cur, i); k <= Math.max(cur, i); k++) set.add(k); return i; }
  set.clear(); return i;
}
/* erster Master = Standardwert des Kernings (k.value) */
function fixFirstMaster(p) { const f = p.masters[0] && p.masters[0].name; if (!f) return; for (const k of p.kerning || []) if (k.mv && k.mv[f] != null) k.value = k.mv[f]; }
/* Eintrag in Masters/Exports ziehen: an die Stelle des Ziels schieben */
export function moveListItem(p, kind, from, to) {
  const L = kind === 'm' ? p.masters : p.instances; if (!L || from === to || from < 0 || to < 0 || from >= L.length || to >= L.length) return false;
  const [x] = L.splice(from, 1); L.splice(to, 0, x); if (kind === 'm') fixFirstMaster(p); return true;
}
let dragItem = null;
export function moveAxis(p, from, to) {
  const n = (p.axes || []).length; if (from === to || from < 0 || to < 0 || from >= n || to >= n) return false;
  const perm = [...Array(n).keys()]; perm.splice(to, 0, perm.splice(from, 1)[0]); const ap = (arr) => perm.map((k) => arr[k]);
  p.axes = ap(p.axes);
  for (const m of p.masters.concat(p.instances || [])) { const l = m.locs || [m.loc]; while (l.length < n) l.push(0); const nl = ap(l); m.locs = n > 1 ? nl : undefined; m.loc = nl[0]; }
  for (const g of app.font.glyphs) for (const L of Object.values(g.layers || {})) { const at = L && L.attr; if (!at) continue; if (Array.isArray(at.coordinates) && at.coordinates.length === n) at.coordinates = ap(at.coordinates); if (Array.isArray(at.axisRules) && at.axisRules.length === n) at.axisRules = ap(at.axisRules); }
  if (p.axes[0]) p.axisName = p.axes[0].name; return true;
}
function bindListDrag() {
  if (root._fiDrag) return; root._fiDrag = true;
  /* Achsen ziehen: Reihenfolge der Achsen samt Master-/Instanz-Koordinaten und Zwischen-/Klammer-Ebenen (FE3-024) */
  let axDrag = null;
  root.addEventListener('dragstart', (e) => { const g = e.target.closest && e.target.closest('[data-ax-drag]'); if (!g) return; axDrag = +g.dataset.axDrag; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'ax'); } catch (er) { /* */ } });
  root.addEventListener('dragover', (e) => { if (axDrag == null) return; if (e.target.closest && e.target.closest('[data-ax-row]')) e.preventDefault(); });
  root.addEventListener('drop', (e) => { if (axDrag == null) return; const r = e.target.closest && e.target.closest('[data-ax-row]'); const from = axDrag; axDrag = null; if (!r) return; e.preventDefault(); if (moveAxis(P(), from, +r.dataset.axRow)) { changed('font'); render(); } });
  root.addEventListener('dragend', () => { axDrag = null; });
  /* Features-Seitenleiste: Einträge ziehen ordnet den Code um; Rechtsklick: Duplicate / Delete */
  let feaDrag = null;
  root.addEventListener('dragstart', (e) => { const b = e.target.closest && e.target.closest('[data-fea-line]'); if (!b) return; feaDrag = +b.dataset.feaLine; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'fea'); } catch (er) { /* */ } b.classList.add('dragging'); });
  root.addEventListener('dragover', (e) => { if (feaDrag == null) return; const b = e.target.closest && e.target.closest('[data-fea-line]'); if (b) { e.preventDefault(); root.querySelectorAll('.feaDropAt').forEach((x) => x.classList.remove('feaDropAt')); b.classList.add('feaDropAt'); } });
  root.addEventListener('drop', async (e) => { if (feaDrag == null) return; const b = e.target.closest && e.target.closest('[data-fea-line]'); const from = feaDrag; feaDrag = null; if (!b) return; e.preventDefault(); const { moveEntry } = await import('./featurespage.js'); if (moveEntry(P(), from, +b.dataset.feaLine)) { setView(P().features || '', null); render(); } });
  root.addEventListener('dragend', () => { feaDrag = null; root.querySelectorAll('.dragging, .feaDropAt').forEach((x) => x.classList.remove('dragging', 'feaDropAt')); });
  root.addEventListener('contextmenu', (e) => { const b = e.target.closest && e.target.closest('[data-fea-line]'); root.querySelector('#feaCtx')?.remove(); if (!b) return; e.preventDefault(); const l = +b.dataset.feaLine; if (!fea.multi.has(l)) { fea.multi = new Set([l]); root.querySelectorAll('[data-fea-line]').forEach((x) => x.classList.toggle('on', +x.dataset.feaLine === l)); const db = root.querySelector('[data-fea-del]'); if (db) db.disabled = false; }
    const m = document.createElement('div'); m.id = 'feaCtx'; m.className = 'fiMenu'; m.style.cssText = 'position:fixed;left:' + e.clientX + 'px;top:' + e.clientY + 'px;z-index:200'; m.innerHTML = '<button data-fea-ctx="dup">Duplicate</button><button data-fea-ctx="del">Delete</button>'; root.appendChild(m);
    const off = (ev) => { if (ev.target.closest && ev.target.closest('#feaCtx')) return; m.remove(); document.removeEventListener('mousedown', off, true); }; document.addEventListener('mousedown', off, true);
    m.addEventListener('click', async (ev) => { const k = ev.target.closest('[data-fea-ctx]'); if (!k) return; ev.stopPropagation(); m.remove(); if (k.dataset.feaCtx === 'del') { root.querySelector('[data-fea-del]')?.click(); return; } const { duplicateEntry } = await import('./featurespage.js'); if (duplicateEntry(P(), l)) render(); }); });
  const key = (el) => (el.dataset.selM != null ? ['m', +el.dataset.selM] : el.dataset.selI != null ? ['i', +el.dataset.selI] : null);
  root.addEventListener('dragstart', (e) => { const b = e.target.closest && e.target.closest('[data-sel-m],[data-sel-i]'); if (!b) return; dragItem = key(b); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'fi'); } catch (er) { /* */ } b.classList.add('dragging'); });
  root.addEventListener('dragover', (e) => { const b = e.target.closest && e.target.closest('[data-sel-m],[data-sel-i]'); if (!b || !dragItem) return; const k = key(b); if (k[0] !== dragItem[0]) return; e.preventDefault(); root.querySelectorAll('.fiSideList .dropAt').forEach((x) => x.classList.remove('dropAt')); b.classList.add('dropAt'); });
  root.addEventListener('drop', (e) => { const b = e.target.closest && e.target.closest('[data-sel-m],[data-sel-i]'); if (!b || !dragItem) return; const k = key(b); if (k[0] !== dragItem[0]) return; e.preventDefault();
    if (moveListItem(app.font.project, k[0], dragItem[1], k[1])) { if (k[0] === 'm') { selM = k[1]; multi2.m.clear(); } else { selI = k[1]; multi2.i.clear(); } changed('font'); } dragItem = null; render(); });
  root.addEventListener('dragend', () => { dragItem = null; root.querySelectorAll('.fiSideList .dropAt, .fiSideList .dragging').forEach((x) => x.classList.remove('dropAt', 'dragging')); });
}
function close() {
  // alle Änderungen als ein Rückgängig-Schritt
  if (JSON.stringify(before.project) !== JSON.stringify(app.font.project) || JSON.stringify(before.glyphs) !== JSON.stringify(app.font.glyphs)) recordFont('Font Info', before);
  root.hidden = true; changed('font');
}
/* Fenster ziehen (Kopfzeile); Änderungen erscheinen sofort in der Schrift (ein Rückgängig-Schritt beim Schließen) */
let fiActive = false;
function bindFiWindow(w) {
  w.addEventListener('mousedown', (e) => { const box = w.querySelector('.shBox'); if (!box) return; w.classList.remove('behind'); const hd = e.target.closest('.fiHead'); if (!hd || e.target.closest('button, input, select, a, nav')) return;
    const r = box.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top; e.preventDefault();
    const mv = (ev) => { app.settings.fiPos = { x: Math.max(0, ev.clientX - dx), y: Math.max(0, ev.clientY - dy) }; placeFi(); }; const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); });
  document.addEventListener('mousedown', (e) => { if (w.hidden) return; const out = !w.contains(e.target) && !e.target.closest('#dialog, .pop, #menuBar, .menuDrop, .ctxMenu, #feaSnipMenu, .feaAc'); if (out) { w.classList.add('behind'); fiActive = false; } else if (w.contains(e.target)) fiActive = true; }, true);
  let t = 0; w.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { if (!w.hidden) changed('font'); }, 400); });
  w.addEventListener('change', () => { if (!w.hidden) changed('font'); });
}
/* Notes: Markdown-Hervorhebung (Handbuch) – farbige Ebene unter dem Textfeld, gleiche Schrift und Zeilen */
const mdLine = (l) => { const e = esc(l); if (/^#{1,6}\s/.test(l)) return '<span class="mdH">' + e + '</span>'; let h = e.replace(/^(\s*)([-*+]|\d+\.)(\s)/, '$1<span class="mdL">$2</span>$3');
  h = h.replace(/(\*\*|__)(?=\S)(.+?)(\1)/g, '<span class="mdM">$1</span><span class="mdB">$2</span><span class="mdM">$3</span>').replace(/(^|[^*])\*(?=\S)([^*]+?)\*(?!\*)/g, '$1<span class="mdM">*</span><span class="mdI">$2</span><span class="mdM">*</span>').replace(/`([^`]+)`/g, '<span class="mdC">`$1`</span>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<span class="mdA">[$1]($2)</span>'); return h; };
function notesHL() { const ta = root.querySelector('.fiNotes'), pre = root.querySelector('.fiNotesHL'); if (!ta || !pre) return; const up = () => { pre.innerHTML = ta.value.split('\n').map(mdLine).join('\n') + '\n'; pre.scrollTop = ta.scrollTop; }; ta.addEventListener('input', up); ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; }); up(); }
function placeFi() { const box = root && root.querySelector('.shBox'); const P0 = app.settings.fiPos; if (!box || !P0) return; box.style.left = Math.min(P0.x, innerWidth - 80) + 'px'; box.style.top = Math.min(P0.y, innerHeight - 40) + 'px'; box.style.transform = 'none'; }
const P = () => app.font.project;
function field(label, key, val, opts = {}) {
  const globe = fiHooks.globe && page === 'font' ? fiHooks.globe(key) : null; /* Handbuch: Globus am lokalisierbaren Feld */
  return '<label class="fi' + (opts.wide || (globe && globe.open) ? ' wide' : '') + '"><span>' + label + '</span>' + (globe ? '<span class="fiGlobeIn">' : '') + (opts.area ? '<textarea data-k="' + key + '" rows="' + (opts.rows || 2) + '">' + esc(val) + '</textarea>' : '<input data-k="' + key + '" value="' + esc(val) + '"' + (opts.num ? ' inputmode="decimal"' : '') + ' spellcheck="false">') + (globe ? globe.btn + '</span>' : '') + (opts.del ? '<button type="button" class="pbtn fiDel" data-gen-del="' + key + '" title="Remove this field">−</button>' : '') + (opts.hint ? '<em>' + opts.hint + '</em>' : '') + (globe ? globe.rows : '') + '</label>';
}
const chk = (key, on, label, hint) => '<label class="chk"' + (hint ? ' title="' + esc(hint) + '"' : '') + '><input type="checkbox" data-k="' + key + '"' + (on ? ' checked' : '') + '> ' + label + '</label>';
export const fiHooks = { masterSects: [], fontSects: [], gShown: new Set(), generalBtn: null }; // weitere Master-Abschnitte aus eigenen Modulen (z. B. ttzones.js)
export function fiRender() { render(); }
const sect = (t, extra) => '<div class="fiSec"><h3>' + t + '</h3>' + (extra || '') + '</div>';

// ---- Achsen: Standardachsen wie in der OpenType-Spezifikation ----
const STD_AXES = [['Weight', 'wght'], ['Width', 'wdth'], ['Optical Size', 'opsz'], ['Italic', 'ital'], ['Slant', 'slnt'], ['Grade', 'GRAD'], ['Thick Stroke', 'XOPQ'], ['Thin Stroke', 'YOPQ'], ['Counter Width', 'XTRA'], ['Uppercase Height', 'YTUC'], ['Lowercase Height', 'YTLC'], ['Ascender Height', 'YTAS'], ['Descender Depth', 'YTDE'], ['Figure Height', 'YTFI'], ['Spacing', 'SPAC'], ['Contrast', 'CNTR'], ['Serif', 'SERF']];
// ---- Custom Parameters: eigene Kurzbeschreibungen; fx = wirkt beim Ductus-Export ----
const CP = [
  { n: 'glyphOrder', d: 'Order of the glyphs in the exported font. One glyph name per entry.', t: 'list', fx: 1, get: (p) => (Array.isArray(p.glyphOrder) ? p.glyphOrder : undefined), set: (p, v) => { p.glyphOrder = v; }, del: (p) => { delete p.glyphOrder; } },
  { n: 'fsType', d: 'Embedding permissions (OS/2 fsType bits). Empty list = installable.', t: 'list', fx: 1, get: (p) => (p.fsType === undefined || p.fsType === '' ? undefined : [0, 1, 2, 3, 8, 9].filter((b) => +p.fsType & (1 << b))), set: (p, v) => { p.fsType = [].concat(v).reduce((a, b) => a | (1 << +b), 0); }, del: (p) => { delete p.fsType; } },
  { n: 'Use Typo Metrics', d: 'Sets the OS/2 flag so apps use the typo line metrics for line spacing.', t: 'bool', fx: 1, get: (p) => (p.useTypoMetrics === undefined ? undefined : p.useTypoMetrics ? 1 : 0), set: (p, v) => { p.useTypoMetrics = !!+v; }, del: (p) => { delete p.useTypoMetrics; } },
  { n: 'Import Font', d: 'On export, glyphs from another .glyphs file are added (only names this font does not have; their kerning comes along). Choose… remembers the file; in the Windows app a full path also works.', t: 'str' },
  { n: 'Export Mac Name Table Entries', d: 'Mac (platform 1) entries are written to the name table by default; switch this off to leave them out.', t: 'bool' },
  { n: 'Compatible name Table', d: 'Writes a legacy Mac name table for older Mac apps (family plus style as the Mac family name, Regular as style). Can confuse other apps such as Microsoft Office: use with care.', t: 'bool' },
  { n: 'Export AAT', d: 'AAT code from a prefix named “morx” (MIF notation) is compiled into a morx table by default; switch this off for a pure OpenType font.', t: 'bool', fx: 1 },
  { n: 'Export morx Table', d: 'Writes the morx table built from the prefix named “morx” (MIF notation; Ductus compiles Noncontextual subtables itself, no Apple tools needed).', t: 'bool', fx: 1 },
  { n: 'ROS', d: 'Makes the exported OTF a CID-keyed font (for CJK), e.g. "Adobe-Identity-0" or "Adobe-Japan1-7" (Registry-Ordering-Supplement). Glyphs named cidNNNNN keep that CID; others get their glyph number.', t: 'str', fx: 1 },
  { n: 'vendorID', d: 'Four-letter vendor code written to the OS/2 table.', t: 'str', fx: 1, get: (p) => p.vendorID, set: (p, v) => { p.vendorID = String(v).slice(0, 4); }, del: (p) => { delete p.vendorID; } },
  { n: 'TTFAutohint options', d: 'Options for the external ttfautohint program when exporting TrueType.', t: 'str', fx: 1, get: (p) => p.ttfAutohintOptions, set: (p, v) => { p.ttfAutohintOptions = String(v); p.ttfAutohint = true; }, del: (p) => { delete p.ttfAutohintOptions; } },
  { n: 'Export SVG Table', d: 'Writes color layers as an SVG table into the font.', t: 'bool', fx: 1, get: (p) => (p.svgTable ? 1 : undefined), set: (p, v) => { p.svgTable = !!+v; }, del: (p) => { delete p.svgTable; } },
  { n: 'Variable Font Origin', d: 'Master that serves as the default instance of the variable font.', t: 'master', fx: 1, get: (p) => p.variableOrigin, set: (p, v) => { p.variableOrigin = String(v); }, del: (p) => { delete p.variableOrigin; } },
  { n: 'Variable Font Style Name', d: 'Style name of the variable font (name ID 17 or 2).', t: 'str' },
  { n: 'variablePostscriptFontName', d: 'PostScript name of the variable font (name ID 6).', t: 'str' },
  { n: 'variableStyleNames', d: 'Localized style names of the variable font.', t: 'str' },
  { n: 'Export STAT Table', d: 'Off: the variable font is written without a STAT table.', t: 'bool' },
  { n: 'Ignore out of bounds instances', d: 'Instances outside the masters are left out of the variable font.', t: 'bool' },
  { n: 'Disable autohinting for glyphs', d: 'These glyphs get no automatic PostScript hints (wildcards like *.sc work).', t: 'list' },
  { n: 'isFixedPitch', d: 'Marks the font as monospaced in the post table.', t: 'bool' },
  { n: 'meta Table', d: 'Writes a meta table. One entry per line, e.g. dlng: Latn, Cyrl and slng: Latn.', t: 'str' },
  { n: 'Prevent Name ID', d: 'These name table IDs are left out of the exported file.', t: 'list' },
  { n: 'openTypeNameDescription', d: 'Free description of the font (name table ID 10).', t: 'str' },
  { n: 'openTypeNameSampleText', d: 'Sample text that apps may show (name table ID 19).', t: 'str' },
  { n: 'panose', d: 'PANOSE classification, ten numbers.', t: 'list' },
  { n: 'unicodeRanges', d: 'Unicode range bits for OS/2. Usually calculated automatically.', t: 'list' },
  { n: 'codePageRanges', d: 'Code page bits for OS/2. Usually calculated automatically.', t: 'list' },
  { n: 'Name Table Entry', d: 'Writes any name table entry, e.g. "1 3 1033; Text".', t: 'str' },
  { n: 'Disable Last Change', d: 'Do not store the date of the last change per glyph.', t: 'bool' },
  { n: "Don't use Production Names", d: 'Keep the readable glyph names in the exported font.', t: 'bool' },
  { n: 'Write lastChange', d: 'Store when each glyph was last changed.', t: 'bool' },
  { n: 'Propagate Anchors', d: 'Pass anchors from base glyphs on to composite glyphs on export.', t: 'bool' },
  { n: 'Enforce Compatibility Check', d: 'Check master compatibility for all glyphs, also those that do not export. While any glyph is incompatible, instances and variable fonts are not exported.', t: 'bool', fx: 1 },
  { n: 'Disable Subroutines', d: 'Do not compress CFF outlines with subroutines.', t: 'bool' },
  { n: 'Decompose Brace Layers', d: 'Variable fonts: decompose components that point to glyphs with intermediate (brace) layers. On by default.', t: 'bool' },
  { n: 'Keep UI-Font Bounding Box', d: 'Keeps conjuncts from stacking below (Oriya): the automatic cjct feature code leaves out the stacked conjuncts. For fonts used in user interfaces with little vertical room.', t: 'bool' },
  { n: 'MakeOTF Compatibility Mode', d: 'Builds the OpenType layout tables the way Adobe’s makeotf does. Ductus keeps this setting in the file; its own feature compiler does not change its output for it yet.', t: 'bool' },
  { n: 'Hangul Composition Groups', d: 'Groups of similarly built Hangul glyphs, one group per entry (names separated by spaces). The first glyph is the key: Glyph › Hangul Syllables gives the others the same jamo variants and component placement, and the filter “Is Hangul Key” finds the keys.', t: 'list' },
  { n: 'Point To Unit Ratio', d: 'Font units per DTP point. Sets the scale of PDF images (Glyph as Image › PDF).', t: 'num' },
  { n: 'Use Line Breaks', d: 'Keep real line breaks in feature code when saving the .glyphs file. Off: line breaks are written as \\012.', t: 'bool' },
  { n: 'Export kern Table', d: 'Also write an old-style kern table (for very old apps).', t: 'bool' },
  { n: 'Variable Font Family Name', d: 'Family name used only for the variable font export.', t: 'str' },
  { n: 'Variable Font File Name', d: 'File name used only for the variable font export.', t: 'str' },
  { n: 'Axis Mappings', d: 'Maps user values (what apps show on the slider) to design values of the masters (avar table). Edit with Axes › Mappings….', t: 'str', fx: 1 },
  { n: 'Color Palettes', d: 'The colors of the color layers (CPAL table). Click the value to edit the palettes.', t: 'str', fx: 1 },
  { n: 'Virtual Master', d: 'An extra point in the design space without a full master, e.g. Height = 100 on a new axis. Only glyphs that get an intermediate layer there change along that axis. Value: [{"Axis": "Height", "Location": 100}].', t: 'str', fx: 1 },
  { n: 'Disable Masters', d: 'Leaves these masters out of this variable font (smaller design space). Master names, comma separated.', t: 'str' },
  { n: 'Feature for Feature Variations', d: 'Feature tag that switches the alternate layers in the variable font (default rvrn). With e.g. ss01 and an alternate layer without limits “[]”, the alternate becomes a stylistic set.', t: 'str', fx: 1 },
  { n: 'Filter', d: 'Runs a filter on every glyph during export.', t: 'str' },
  { n: 'PreFilter', d: 'Runs a filter before overlaps are removed during export.', t: 'str' },
  { n: 'Remove Glyphs', d: 'Glyph names that are left out on export.', t: 'list' },
  { n: 'Keep Glyphs', d: 'Only these glyphs are exported.', t: 'list' },
  { n: 'Decompose Glyphs', d: 'These glyphs are decomposed on export.', t: 'list' },
  { n: 'Rename Glyphs', d: 'Swap glyphs on export, e.g. "a=a.ss01".', t: 'list' },
  { n: 'Default Layer Width', d: 'Width of new glyphs.', t: 'num' },
  { n: 'CJK Grid', d: 'Divides the em box into this many rows and columns in the Edit view (CJK, Hangeul).', t: 'num' },
  { n: 'Color Palette for CPAL', d: 'Number of the color palette that is exported first (the default palette) in the CPAL table.', t: 'num' },
  { n: 'Color Palette for SVG', d: 'Number of the color palette whose colors are used for the SVG table.', t: 'num' },
  { n: 'Export COLR Table', d: 'Off: no COLR/CPAL table is written (for example when only the SVG or sbix table should carry the colors).', t: 'bool' },
  { n: 'Export sbix Table', d: 'Off: no sbix bitmap table is written, even if glyphs have iColor layers or images.', t: 'bool' },
  { n: 'SBIX to SVG', d: 'Pixel size whose iColor layers are written as images into the SVG table (or the next larger size, else the largest available). 1 = largest.', t: 'num' },
  { n: 'Ductus sbix Sizes', d: 'Pixel sizes for sbix bitmaps made from glyph images, e.g. 32 64 160 (iColor layers bring their own size). Set in Window › Color Palettes.', t: 'str' },
  { n: 'TTFOvershootSuppressionBelowPPM', d: 'Below this pixel size (ppem), TrueType Snap hints flatten overshoots to the flat edge of their zone.', t: 'num' },
  { n: 'TTFZoneRoundingThreshold', d: 'Pixels added to positive TrueType zone positions before rounding, so zones round up sooner (xHeight: twice). Default 0.09375.', t: 'num' },
  { n: 'TTFMinimumDistance', d: 'Smallest length in pixels a hinted TrueType stem is drawn with. Default 0.25.', t: 'num' },
  { n: 'TTFDontPreserveDiagonals', d: 'Manual TrueType hinting: points on slanted straight stems move straight up/down instead of along the slant (angles are not preserved).', t: 'bool' },
  { n: 'TTFFamilyZonesThreshold', d: 'Pixel size (PPM) below which the family TrueType zones (TTFZones as a font parameter) replace the master zones.', t: 'num' },
  { n: 'TTFAutohint control instructions', d: 'Extra instructions for ttfautohint, one per line (its control file syntax, e.g. a touch 2 yshift 0.5 @ 12).', t: 'str' },
  { n: 'TrueType Curve Error', d: 'Largest allowed deviation (units) when curves are converted to TrueType. Smaller = more points. Default 0.5.', t: 'num' },
  { n: 'TTFAutohint binary path', d: 'Path to your own ttfautohint program (used when Preferences name none).', t: 'str' },
  { n: 'cvt Table', d: 'TrueType cvt values, written before the values of the TrueType hints.', t: 'list' },
  { n: 'prep Table Assembly', d: 'TrueType assembly for the prep table (e.g. PUSHB[ ] 1 SMD[ ]), run after the generated prep.', t: 'str' },
  { n: 'fpgm Table Assembly', d: 'TrueType assembly for the fpgm table (function definitions).', t: 'str' },
  { n: 'Get Hints From Master', d: 'Name of the master whose hints (PostScript and TrueType) are used for all instances. Default: the first master.', t: 'str' },
  { n: 'blueScale', d: 'PostScript BlueScale: up to which size overshoots are suppressed. Empty = calculated from the largest zone.', t: 'num' },
  { n: 'blueShift', d: 'PostScript BlueShift: overshoots smaller than this (units) are suppressed. Default 7.', t: 'num' },
  { n: 'blueFuzz', d: 'PostScript BlueFuzz: extends every alignment zone by this many units. Default 1.', t: 'num' },
  { n: 'Family Alignment Zones', d: 'Alignment zones shared by the whole family (FamilyBlues). One entry per zone: position and size, e.g. 500 16.', t: 'list' },
  { n: 'TTFBlueFuzz', d: 'Extends every TrueType zone above and below by this many units. Default 1.', t: 'num' },
  { n: 'gasp Table', d: 'Rendering ranges for TrueType: two sizes in ppem, e.g. 8, 20 (no hinting and symmetric smoothing below the first, hinting up to the second, symmetric smoothing with hinting above).', t: 'list' },
  { n: 'shoulderHeight', d: 'Height of the shoulder (headline) for Devanagari and similar scripts; shown as a line in the Edit view.', t: 'num' },
  { n: 'CJK Guide', d: 'Draws a centered square inside the em box; the value is its size in percent of the em.', t: 'num' },
  { n: 'CJK Grid Horizontal', d: 'Number of columns of the CJK grid (overrides CJK Grid for the columns).', t: 'num' },
  { n: 'CJK Grid Vertical', d: 'Number of rows of the CJK grid (overrides CJK Grid for the rows).', t: 'num' },
  { n: 'Design Grid', d: 'Draws a grid over the em box in the Edit view, like CJK Grid.', t: 'num' },
  { n: 'DisableAllAutomaticBehaviour', d: 'Export without automatic features, automatic component alignment and automatically added variant composites.', t: 'bool' },
  { n: 'Color Layers to SVG', d: 'Writes the color layers as an SVG table. In a layered color font: stacks all masters that have a Master Color into one SVG color font.', t: 'bool' },
  { n: 'Color Layers to COLR', d: 'Layered color font: stacks all masters that have a Master Color into COLR/CPAL tables (first master on top).', t: 'bool' },
  { n: 'Ignore Vertical Hints', d: 'Manual TrueType hints that work horizontally (on vertical stems) are left out on export.', t: 'bool' },
  { n: 'Export vmtx Table', d: 'Writes vertical metrics (vhea and vmtx) for vertical text. Off removes them.', t: 'bool' },
  { n: 'Webfont Only', d: 'Leaves out glyph names, Mac names and family grouping names, so the file is meant for the web only.', t: 'bool' },
  { n: 'Decompose Components', d: 'TrueType: writes all glyphs (or only the listed ones) as outlines instead of keeping their components.', t: 'list' },
  { n: 'Decompose Components in Variable Font', d: 'Like Decompose Components, but only for the variable font export.', t: 'list' },
  { n: 'Keep Transformed Components', d: 'TrueType: scaled or rotated components stay components (slanted ones are always decomposed).', t: 'bool' },
  { n: 'Optimize Variable Deltas', d: 'Variable font: leaves out point deltas that the rasterizer can work out itself (IUP). On by default; off keeps all deltas.', t: 'bool' },
  { n: 'Variable Font Optimize Deltas', d: 'Same as Optimize Variable Deltas.', t: 'bool' },
  { n: 'Keep Overlapping Components', d: 'TrueType: overlapping components stay components and are marked as overlapping.', t: 'bool' },
  { n: 'Use Arabic Presentation Form Unicodes', d: 'Positional Arabic forms (beh-ar.init …) without own Unicode get the old presentation form code points (FB50–FEFF).', t: 'bool' },
  { n: 'Keep Kerning in one Lookup', d: 'All kerning pairs go into one lookup instead of separate lookups for letters and marks.', t: 'bool' },
  { n: 'Use Extension Kerning', d: 'Writes the GPOS lookups as extension lookups (32-bit offsets), for very large kerning.', t: 'bool' },
  { n: 'Write DisplayStrings', d: 'Off (0): the texts of the Edit tabs are not saved in the file (DisplayStrings).', t: 'bool', fx: 1 },
  { n: 'Ignore custom GlyphData file', d: 'This font uses only the built-in glyph data, not your own GlyphData (Glyph › Custom GlyphData…). Takes effect when the font is opened.', t: 'bool', fx: 1 },
  { n: 'Fit Curve Panel Settings', d: 'Lowest and highest tension of the Fit Curve palette for this font, e.g. "56;75".', t: 'str', fx: 1 },
  { n: 'Update Features', d: 'Automatic feature code is always created anew when the file is opened, instead of the code stored in the file.', t: 'bool', fx: 1 },
  { n: 'InterpolationWeightY', d: 'Interpolates the y coordinates at this value of the first axis instead of the instance value.', t: 'num' },
  { n: 'Link Metrics With Master', d: 'Take the metrics of all masters from one master.', t: 'master' },
];
// Master- und Instanz-Parameter (Schriftinfo › Masters bzw. Exports, eigener Abschnitt „Custom Parameters“)
const CPM = [
  ['Alignment Zones', 'PostScript alignment zones of this master, replacing the zones from the metrics. One entry per zone: position and size, e.g. 520 12 (negative size = zone below).', 'list'],
  ['Import Master', 'On export, this master takes its outlines, widths and metrics from a master of another .glyphs file (same glyph names). Choose… remembers the file; in the Windows app a full path also works.', 'str'],
  ['Master Color', 'Color of this master in the master switcher (red, green, blue, alpha; 0–255).', 'list'],
  ['Master Color Dark', 'Master color for dark mode (Ductus has a light interface only; kept in the file).', 'list'],
  ['Master Background Color', 'Background color of the Edit view for this master.', 'list'],
  ['Master Background Color Dark', 'Background color for dark mode (Ductus has a light interface only; kept in the file).', 'list'],
  ['Master Stroke Color', 'Outline color of this master when all masters are shown (Select All Layers, Show All Masters).', 'list'],
  ['Master Stroke Color Dark', 'Outline color for dark mode (Ductus has a light interface only; kept in the file).', 'list'],
  ['Master Icon Glyph Name', 'Glyph whose outline is shown as the icon of this master.', 'str'],
  ['Axis Location', 'User-facing axis value of this master, e.g. Weight = 400 (used for the avar mapping; applied when the file is opened).', 'str'],
  ['Link Metrics With Master', 'This master takes its metrics from another master.', 'master'],
  ['Link Metrics With First Master', 'This master takes its metrics from the first master.', 'bool'],
  ['Default Layer Width', 'Width of new glyphs in this master.', 'num'],
  ['smallCapHeight', 'Height of small capitals: shown instead of the x-height for small cap glyphs, and an alignment zone on export.', 'num'],
  ['ascender', 'Ascender for one script in the Edit view, e.g. "cyrillic: 720". One parameter per script.', 'str'],
  ['capHeight', 'Cap height for one script in the Edit view, e.g. "adlam: 680".', 'str'],
  ['descender', 'Descender for one script in the Edit view, e.g. "arabic: -300".', 'str'],
  ['strikeoutPosition', 'Position of the strikeout line (OS/2).', 'num'],
  ['strikeoutSize', 'Thickness of the strikeout line (OS/2).', 'num'],
  ['subscriptXSize', 'Subscript size, horizontal (OS/2).', 'num'], ['subscriptYSize', 'Subscript size, vertical (OS/2).', 'num'], ['subscriptXOffset', 'Subscript offset, horizontal (OS/2).', 'num'], ['subscriptYOffset', 'Subscript offset, vertical (OS/2).', 'num'],
  ['superscriptXSize', 'Superscript size, horizontal (OS/2).', 'num'], ['superscriptYSize', 'Superscript size, vertical (OS/2).', 'num'], ['superscriptXOffset', 'Superscript offset, horizontal (OS/2).', 'num'], ['superscriptYOffset', 'Superscript offset, vertical (OS/2).', 'num'],
  ['CJK Grid', 'Divides the em box into this many rows and columns in the Edit view.', 'num'],
  ['CJK Grid Horizontal', 'Number of columns of the CJK grid.', 'num'], ['CJK Grid Vertical', 'Number of rows of the CJK grid.', 'num'],
  ['vheaVertAscender', 'Ascender for vertical text (vhea). Writes vhea and vmtx.', 'num'], ['vheaVertDescender', 'Descender for vertical text (vhea).', 'num'], ['vheaVertLineGap', 'Line gap for vertical text (vhea).', 'num'],
  ['shoulderHeight', 'Height of the shoulder (headline) for Devanagari and similar scripts.', 'num'],
  ['TTF Stems', 'Stems for TrueType hinting of this master.', 'list'],
  ['blueFuzz', 'PostScript BlueFuzz: how far outside an alignment zone a point may lie and still snap (font units).', 'num'],
  ['blueScale', 'PostScript BlueScale: up to which size overshoots are suppressed (e.g. 0.039625).', 'str'],
  ['blueShift', 'PostScript BlueShift: overshoots smaller than this stay hidden at small sizes.', 'num'],
].map(([n, d, t]) => ({ n, d, t }));
/* Handbuch: Vertikalmetriken sind Master-Parameter (typoAscender …). Wert liegt am Master; neu hinzugefügt startet er mit dem berechneten Wert. */
for (const [k, d] of [['typoAscender', 'Ascender for line spacing (OS/2 sTypoAscender).'], ['typoDescender', 'Descender for line spacing (OS/2 sTypoDescender).'], ['typoLineGap', 'Line gap (OS/2 sTypoLineGap).'], ['hheaAscender', 'Ascender in the hhea table (used by Mac apps).'], ['hheaDescender', 'Descender in the hhea table.'], ['hheaLineGap', 'Line gap in the hhea table.'], ['winAscent', 'Clipping height above the baseline on Windows (OS/2 usWinAscent).'], ['winDescent', 'Clipping depth below the baseline on Windows (OS/2 usWinDescent, positive).'], ['underlinePosition', 'Position of the underline (post table).'], ['underlineThickness', 'Thickness of the underline (post table).']])
  CPM.splice(CPM.findIndex((c) => c.n === 'smallCapHeight'), 0, { n: k, d: d + ' Without it the value is calculated on export.', t: 'num', fx: 1, get: (m) => (m[k] === undefined || m[k] === '' ? undefined : +m[k]), set: (m, v) => { m[k] = Math.round(+v || 0); }, del: (m) => { delete m[k]; }, defv: (m, p) => vmetricDefaults(p, m)[k] });
const CPI = [
  ['Scale to UPM', 'Scales the whole instance to this units-per-em value on export (e.g. 2048 for TrueType).', 'num'],
  ['unitsPerEm', 'Units per em of this instance; outlines, metrics and kerning are scaled to it on export.', 'num'],
  ['Export AAT', 'Switch off to leave out the morx table (AAT) for this instance.', 'bool'],
  ['Export Mac Name Table Entries', 'Switch off to leave out the Mac (platform 1) name entries for this instance.', 'bool'],
  ['Compatible name Table', 'Legacy Mac name table for this instance (family plus style as the Mac family name).', 'bool'],
  ['ROS', 'Makes the exported OTF a CID-keyed font (for CJK), e.g. "Adobe-Identity-0" or "Adobe-Japan1-7" (Registry-Ordering-Supplement). Glyphs named cidNNNNN keep that CID; others get their glyph number.', 'str'],
  ['TrueType Keep GlyphOrder', 'Keeps the glyph order of the file; only space moves up behind .notdef. Without it NULL, CR and space come first.', 'bool'],
  ['Local Interpolation', 'Interpolates some glyphs at another place, e.g. "120; include: a, g, s" (one value per axis, then include: and the glyph names).', 'str'],
  ['InterpolationWeightY', 'Interpolates the y coordinates at this value of the first axis instead of the instance value.', 'num'],
  ['Webfont Only', 'Leaves out glyph names, Mac names and family grouping names in this instance.', 'bool'],
  ['Decompose Components', 'TrueType: all glyphs (or the listed ones) of this instance become outlines.', 'list'],
  ['Keep Transformed Components', 'TrueType: scaled or rotated components of this instance stay components.', 'bool'],
  ['Keep Overlapping Components', 'TrueType: overlapping components of this instance stay components.', 'bool'],
  ['Export vmtx Table', 'Writes (on) or removes (off) vertical metrics in this instance.', 'bool'],
  ['Export Glyphs', 'These glyphs are exported in this instance even if their Export checkbox is off (wildcards like *.sc work).', 'list'],
  ['Scale to UPM', 'Scales outlines, metrics and kerning of this instance to another units-per-em value (e.g. 2048 for TrueType).', 'num'],
  ['Disable Masters', 'These masters do not contribute to this instance. Master names, comma separated.', 'str'],
  ['Color Layers to COLR', 'Layered color font: stacks all masters that have a Master Color into COLR/CPAL tables (first master on top).', 'bool'],
  ['Color Layers to SVG', 'Layered color font: stacks all masters that have a Master Color into an SVG table.', 'bool'],
  ['styleNames', 'Localized style names (name ID 2, or 17 with typographic names).', 'list'],
  ['Keep Glyphs', 'Only these glyphs are exported.', 'list'],
  ['Decompose Glyphs', 'These glyphs are decomposed on export (TrueType files otherwise keep glyphs made only of components as composites).', 'list'],
  ['Reencode Glyphs', 'Give glyphs other Unicode values in this instance, e.g. "a.ss01=0061".', 'list'],
  ['Remove Features', 'Feature tags left out of this instance, e.g. "liga, dlig". Automatic code for them is not generated.', 'list'],
  ['Replace Feature', 'New code for a feature: the tag, a semicolon, then the code, e.g. "liga; sub f i by fi;".', 'str'],
  ['Add Feature', 'Adds a feature to this instance: tag; code.', 'str'],
  ['Remove Classes', 'OpenType classes left out of this instance.', 'list'],
  ['Replace Class', 'New content for a class: name; glyphs.', 'str'],
  ['Add Class', 'Adds a class to this instance: name; glyphs.', 'str'],
  ['Replace Prefix', 'Replaces the prefix with this name ("# Prefix: name" in the code) for this instance: name; code. Without such a prefix the code is added.', 'str'],
  ['Remove Prefixes', 'Names of prefixes left out of this instance.', 'list'],
  ['Add Prefix', 'Adds code before all features of this instance: name; code.', 'str'],
  ['styleMapFamilyName', 'Family name for style linking (name ID 1).', 'str'],
  ['styleMapStyleName', 'Style name for style linking: Regular, Bold, Italic or Bold Italic (name ID 2).', 'str'],
  ['preferredFamilyName', 'Typographic family name (name ID 16).', 'str'],
  ['preferredSubfamilyName', 'Typographic style name (name ID 17).', 'str'],
  ['WWSFamilyName', 'Family name for weight, width and slope (name ID 21).', 'str'],
  ['WWSSubfamilyName', 'Style name for weight, width and slope (name ID 22).', 'str'],
  ['postscriptFullName', 'Full font name (name ID 4).', 'str'],
  ['compatibleFullName', 'Full name shown in Mac menus (name ID 18).', 'str'],
  ['uniqueID', 'Unique font identifier (name ID 3).', 'str'],
  ['versionString', 'Version text (name ID 5); %d.%03d or {version} is replaced by the version number.', 'str'],
  ['openTypeNameDescription', 'Free description of the font (name ID 10).', 'str'],
  ['openTypeNameSampleText', 'Sample text that apps may show (name ID 19).', 'str'],
  ['Name Table Entry', 'Writes any name table entry, e.g. "1 3 1033; Text".', 'str'],
  ['vendorID', 'Four-letter vendor code written to the OS/2 table.', 'str'],
  ['panose', 'PANOSE classification, ten numbers.', 'list'],
  ['unicodeRanges', 'Unicode range bits for OS/2.', 'list'],
  ['codePageRanges', 'Code page bits for OS/2.', 'list'],
  ['fileName', 'File name of this instance, without extension.', 'str'],
  ['Export Folder', 'Subfolder inside the export folder for this instance.', 'str'],
  ['Save as TrueType', 'Export this instance as TrueType (.ttf) even when OpenType/CFF is chosen.', 'bool'],
  ['Webfont Formats', 'Webfont formats for this instance: WOFF, WOFF2.', 'list'],
  ['Axis Location', 'User-facing axis value of this instance.', 'str'],
  ['Autohint', 'Hint this instance automatically.', 'bool'],
  ['TTFAutohint options', 'Options for the external ttfautohint program.', 'str'],
  ['Disable Last Change', 'Do not store the date of the last change.', 'bool'],
  ['Prevent Name ID', 'These name table IDs are left out of the exported file (e.g. 4 or 18).', 'list'],
  ['Has WWS Names', 'Sets OS/2 fsSelection bit 8: the family follows the weight/width/slope model.', 'bool'],
  ['isFixedPitch', 'Marks the font as monospaced in the post table.', 'bool'],
  ['Post Table Type', 'Version of the post table: 2 keeps glyph names, 3 leaves them out (smaller file).', 'num'],
  ['Remove post names for webfonts', 'WOFF and WOFF2 files get a post table without glyph names.', 'bool'],
  ['Export OpenType', 'Off: the file has no OpenType layout tables (GSUB, GPOS, GDEF).', 'bool'],
  ['Export PostScript Hints', 'Off: CFF fonts are written without hints and alignment zones.', 'bool'],
  ['Export TrueType Hints', 'Off: TrueType fonts are written without instructions.', 'bool'],
  ['Instance Preview', 'Glyph names shown in the preview of this instance (instead of the sample text).', 'list'],
  ['Optical Size', 'Builds the size feature: design size; subfamily ID; range start; range end; menu name (sizes in tenths of a point, e.g. 120; 1; 90; 140; Text).', 'str'],
  ['Keep Kerning in one Lookup', 'All kerning pairs go into one lookup (for apps that read only the first kerning lookup).', 'bool'],
  ['Italic Style Linking', 'Variable font: the STAT table links this upright font to its italic (ital 0 → 1).', 'bool'],
  ['Export STAT Table', 'Off: the variable font is written without a STAT table.', 'bool'],
  ['Ignore out of bounds instances', 'Instances outside the masters are left out of the variable font.', 'bool'],
  ['Disable autohinting for glyphs', 'These glyphs get no automatic PostScript hints (wildcards like *.sc work).', 'list'],
  ['preferredFamilyNames', 'Typographic family name (name ID 16), one entry per language.', 'str'],
  ['preferredSubfamilyNames', 'Typographic style name (name ID 17), one entry per language.', 'str'],
  ['styleMapFamilyNames', 'Family name for style linking (name ID 1), one entry per language.', 'str'],
  ['styleMapStyleNames', 'Style name for style linking (name ID 2), one entry per language.', 'str'],
  ['meta Table', 'Writes a meta table. One entry per line, e.g. dlng: Latn, Cyrl and slng: Latn.', 'str'],
].map(([n, d, t]) => ({ n, d, t, ...(n === 'Scale to UPM' || n === 'unitsPerEm' ? { fx: 1 } : {}) }));
/* Handbuch: Familienname, PostScript-Name, Remove/Rename Glyphs und STAT-Angaben einer Instanz sind Parameter. Werte bleiben an der Instanz (x.familyName …). */
for (const [n, k, d, t] of [['familyName', 'familyName', 'Family name of this instance only (e.g. to split a family).', 'str'], ['postscriptFontName', 'postscriptFontName', 'PostScript name of this instance (name ID 6).', 'str'], ['Remove Glyphs', 'removeGlyphs', 'Glyphs left out of this instance (wildcards like *.sc work).', 'list'], ['Rename Glyphs', 'renameGlyphs', 'Swap glyphs in this instance, e.g. "a=a.ss01".', 'list'], ['Style Name as STAT entry', 'statEntry', 'Writes the style name as a STAT value for this axis (axis tag).', 'str'], ['Elidable STAT Axis Value Name', 'statElidable', 'Marks this style name as elidable in STAT for this axis (axis tag).', 'str']])
  CPI.unshift({ n, d, t, fx: 1, get: (x) => (x[k] === undefined ? undefined : t === 'list' ? String(x[k]).split(/[\s,]+/).filter(Boolean) : x[k]), set: (x, v) => { x[k] = Array.isArray(v) ? v.join(' ') : String(v ?? ''); }, del: (x) => { delete x[k]; } }); /* leerer Wert = Zeile bleibt stehen (wie frisch hinzugefügt in Glyphs) */
for (const c of CP.concat(CPM, CPI)) if (EXPORT_PARAMS.includes(c.n) || MORE_PARAMS.includes(c.n) || ['CJK Grid', 'CJK Grid Horizontal', 'CJK Grid Vertical', 'Design Grid', 'CJK Guide'].includes(c.n)) c.fx = 1;
for (const n of ['Import Font', 'Import Master', 'ROS']) for (const c of CP.concat(CPM, CPI)) if (c.n === n) c.fx = 1;
for (const n of ['Default Layer Width', 'CJK Grid', 'CJK Grid Horizontal', 'CJK Grid Vertical', 'shoulderHeight']) { const c = CPM.find((x) => x.n === n); if (c) c.fx = 1; }
let cpScope = 'font'; // font | m | i (folgt der Seite)
const cpRowSel = new Set(); let cpRowKey = '', cpRowAnchor = 0; /* gewählte Parameterzeilen (Strg-/Umschalt-Klick) */
const cpListOf = () => (cpScope === 'm' ? CPM : cpScope === 'i' || cpScope === 'vf' ? CPI : CP);
function cpOwner(p) { return cpScope === 'm' ? p.masters[selM] : cpScope === 'vf' ? (p.vfSettings || [])[selVF] : cpScope === 'i' ? (p.instances || [])[selI] : p; }
let selVF = -1; /* gewählte Variable-Font-Einstellung in der Exportliste (-1 = Instanz) */
{ const ds = CP.find((c) => c.n === 'Disable Subroutines'); if (ds) ds.d += ' (Ductus never uses subroutines, so this is always the case.)'; const dg = CP.find((c) => c.n === 'Decompose Glyphs'); if (dg) dg.d += ' (TrueType files otherwise keep glyphs made only of components as composites.)'; }
const cpKnown = (c) => !!(c && c.get && c.set && cpListOf().includes(c));
const cpOf = (n) => cpListOf().find((c) => c.n === n) || CP.concat(CPM, CPI).find((c) => c.n === n); /* Parameter aus einer anderen Ebene (z. B. Instanz-Parameter in der Schrift) bleiben erklärt */
function cpRows(p0) {
  const rows = []; const p = cpOwner(p0) || {};
  for (const c of cpListOf()) if (c.get && c.get(p) !== undefined) rows.push({ n: c.n, v: c.get(p), known: true }); /* eingebaute Werte (Schrift, Master: Vertikalmetriken, Instanz: Namen/Glyphen) stehen wie in Glyphs als Parameter da */
  (p.customParams || []).forEach((x, i) => rows.push({ n: x.name, v: x.value, idx: i, off: !!x.disabled }));
  return rows;
}
const cpText = (v) => (Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''));
function cpParse(n, txt) {
  const c = cpOf(n); const t = c ? c.t : 'str'; const s0 = String(txt).trim();
  if (t === 'list') return s0 ? s0.split(/\s*,\s*|\s+/).filter(Boolean).map((x) => (/^-?\d+(\.\d+)?$/.test(x) ? +x : x)) : [];
  if (t === 'bool') return /^(1|true|yes|on)$/i.test(s0) ? 1 : 0;
  if (t === 'num') return +s0 || 0;
  if (s0.startsWith('{') || s0.startsWith('[')) { try { return JSON.parse(s0); } catch (e) {} }
  return s0;
}
function fontPage(p) {
  const ax = p.axes || [];
  const gShow = (k) => (p[k] != null && p[k] !== '') || fiHooks.gShown.has(k); /* wie Glyphs 4: weitere Felder über „+“ bei General */
  let h = sect('General', fiHooks.generalBtn ? fiHooks.generalBtn(p) : '') + '<div class="fiGrid">' + field('Family Name', 'familyName', p.familyName, { wide: true }) +
    '<label class="fi"><span>Units per Em</span><div class="fiIn"><input data-k="unitsPerEm" value="' + esc(p.unitsPerEm) + '" inputmode="decimal" spellcheck="false"><button class="pbtn fiIco" id="fiScale" title="Scale the font: outlines, metrics and kerning to a new size"><svg viewBox="0 0 12 12" width="12" height="12"><path d="M6 1 3.5 3.8h5zM6 11 3.5 8.2h5zM5.4 3.5h1.2v5H5.4z" fill="currentColor"/></svg></button></div></label>' +
    (() => { const m = /^\s*(\d+)(?:\.(\d+))?/.exec(String(p.version || '1.000')) || [0, '1', '0']; return '<label class="fi"><span>Version</span><div class="fiIn fiVer"><input data-ver="maj" value="' + esc(m[1]) + '" inputmode="numeric" spellcheck="false" title="Major version (↑↓)"><b>.</b><input data-ver="min" value="' + esc(String(+(m[2] || 0)).padStart(3, '0')) + '" inputmode="numeric" spellcheck="false" title="Minor version (↑↓)"><span class="fiStep"><button data-ver-step="1" title="Next minor version">▲</button><button data-ver-step="-1" title="Previous minor version">▼</button></span></div></label>'; })() +
    '<label class="fi"><span>Creation Date</span><div class="fiIn"><input data-k="date" value="' + esc(p.date || '') + '" placeholder="set on export" spellcheck="false" title="↑↓ change the day"><span class="fiStep"><button data-date-step="1" title="One day later">▲</button><button data-date-step="-1" title="One day earlier">▼</button></span><button class="pbtn" id="fiNow" title="Set to now">Now</button></div></label>' +
    (gShow('designer') ? field('Designer', 'designer', p.designer, { del: 1 }) : '') + (gShow('designerURL') ? field('Designer URL', 'designerURL', p.designerURL, { del: 1 }) : '') + (gShow('manufacturer') ? field('Manufacturer', 'manufacturer', p.manufacturer, { del: 1 }) : '') + (gShow('copyright') ? field('Copyright', 'copyright', p.copyright, { wide: true, del: 1 }) : '') + (gShow('license') ? field('License', 'license', p.license, { wide: true, area: true, rows: 3, del: 1 }) : '') + '</div>';
  h += fiHooks.fontSects.map((f) => f(p)).join('');
  h += sect('Axes', '<button class="pbtn" id="fiAxMap" title="Axis Mappings: which user value (slider) gives which design value">Mappings…</button><div class="fiMenuWrap"><button class="pbtn add" data-add-ax-menu title="Add axis">+</button>' + (cpPick === 'axes' ? '<div class="fiMenu">' + STD_AXES.map(([n, t]) => '<button data-add-ax="' + t + '" data-name="' + n + '"' + (ax.some((a) => a.tag === t) ? ' disabled' : '') + '>' + n + ' <em>' + t + '</em></button>').join('') + '<button data-add-ax="XXXX" data-name="Custom">Custom… <em>own tag</em></button></div>' : '') + '</div>') +
    '<div class="fiTable"><div class="fiTh"><span>Name</span><span>Tag</span><span>Hidden</span><span></span></div>' + ax.map((a, i) => '<div class="fiTr" data-ax-row="' + i + '"><div class="fiAxName">' + (ax.length > 1 ? '<span class="fiAxGrip" draggable="true" data-ax-drag="' + i + '" title="Drag to reorder the axes"></span>' : '') + '<input data-ax="' + i + '" data-f="name" value="' + esc(a.name) + '"><button class="fiAxPop" data-ax-pop="' + i + '" title="Predefined axes">▾</button>' + (cpPick === 'axpop' + i ? '<div class="fiMenu">' + STD_AXES.map(([n, t]) => '<button data-ax-set="' + i + '" data-name="' + esc(n) + '" data-tag="' + t + '">' + esc(n) + ' <span class="muted">' + t + '</span></button>').join('') + '</div>' : '') + '</div><input data-ax="' + i + '" data-f="tag" value="' + esc(a.tag) + '" maxlength="4" spellcheck="false"><input type="checkbox" data-ax="' + i + '" data-f="hidden"' + (a.hidden ? ' checked' : '') + ' title="Hide axis in apps (still works)"><button class="pbtn" data-del-ax="' + i + '" title="Remove axis">−</button></div>').join('') + '</div>';
  h += cpSect(p);
  return h;
}
// Number Values (wie Glyphs: Namen gelten für alle Master, Wert je Master; im Feature-Code als ${name} nutzbar)
function numbersSect(p, m) {
  const N = p.numbers || []; const nv = m.numberValues || {};
  return sect('Number Values', '<button class="pbtn add" data-num-add title="Add a number">+</button>') + (N.length ? '<div class="fiTable nums">' + N.map((n, k) => '<div class="fiTr"><input data-num-name="' + k + '" value="' + esc(n) + '" spellcheck="false" title="Name (the same in all masters)"><input data-num-val="' + k + '" value="' + esc(nv[n] ?? '') + '" placeholder="0" inputmode="decimal" title="Value in this master"><button class="pbtn" data-num-del="' + k + '" title="Remove">−</button></div>').join('') + '</div>' : '<div class="hint">No numbers. Numbers have one value per master and can be used in feature code as ${name}, e.g. for kerning that changes with the weight.</div>');
}
const ZL = { ascender: 'Ascender', capHeight: 'Cap Height', xHeight: 'x-Height', baseline: 'Baseline', descender: 'Descender' };
const WEIGHTS = [[100, 'Thin'], [200, 'ExtraLight'], [300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'SemiBold'], [700, 'Bold'], [800, 'ExtraBold'], [900, 'Black']];
const WIDTHS = [[1, 'Ultra Condensed'], [2, 'Extra Condensed'], [3, 'Condensed'], [4, 'Semi Condensed'], [5, 'Medium (normal)'], [6, 'Semi Expanded'], [7, 'Expanded'], [8, 'Extra Expanded'], [9, 'Ultra Expanded']];
const mf = (i, label, f, v, wide) => '<label class="fi' + (wide ? ' wide' : '') + '"><span>' + label + '</span><input data-m="' + i + '" data-f="' + f + '" value="' + esc(v) + '" spellcheck="false"></label>';
const inf = (i, label, f, v, wide) => '<label class="fi' + (wide ? ' wide' : '') + '"><span>' + label + '</span><input data-inst="' + i + '" data-f="' + f + '" value="' + esc(v) + '" spellcheck="false"></label>';
function sideList(items, sel, attr, buttons, extra = '') {
  const ms = attr === 'sel-m' ? multi2.m : attr === 'sel-i' ? multi2.i : null; const drag = !!ms;
  return '<aside class="fiSide"><div class="fiSideList">' + items.map((t, i) => '<button data-' + attr + '="' + i + '"' + (drag ? ' draggable="true" title="Drag to reorder · Ctrl/Shift-click selects several"' : '') + ' class="' + (i === sel || (ms && ms.size > 1 && ms.has(i)) ? 'on' : '') + (t.off ? ' off' : '') + '">' + (t.icon ? '<span class="fiLIcon">' + t.icon + '</span>' : '') + '<b>' + esc(t.name) + '</b>' + (t.sub ? '<em>' + esc(t.sub) + '</em>' : '') + '</button>').join('') + extra + '</div><div class="fiSideBar">' + buttons + '</div></aside>';
}
// Vertikale Metriken (OS/2 typo/win, hhea, Unterstreichung): leer = Ductus rechnet den Wert beim Export aus (grau angezeigt)
const bbCache = new Map();
export function vmetricDefaults(p, m) {
  const upm = +p.unitsPerEm || 1000, asc = +(m.ascender ?? p.ascender) || 0, desc = +(m.descender ?? p.descender) || 0;
  const ck = m.name + '|' + app.font.rev; let bb = bbCache.get(ck); if (!bb) { bb = [asc, desc]; for (const g of app.font.glyphs) { if (g.export === false) continue; const b = app.font.bounds && app.font.bounds(g.name, m.name); if (b) { if (b.yMax > bb[0]) bb[0] = b.yMax; if (b.yMin < bb[1]) bb[1] = b.yMin; } } bbCache.set(ck, bb); } const [yMax, yMin] = bb;
  const gap = Math.max(0, Math.floor(upm * 1.2) - asc + desc);
  return { typoAscender: asc, typoDescender: desc, typoLineGap: gap, hheaAscender: asc + gap, hheaDescender: desc, hheaLineGap: 0, winAscent: Math.ceil(Math.max(asc + gap, yMax)), winDescent: Math.ceil(Math.max(Math.abs(desc), -yMin)), underlinePosition: Math.round(upm * -0.1), underlineThickness: Math.round(upm * 0.05) };
}
// Stems wie Glyphs: beliebig viele benannte waagrechte/senkrechte Stämme, Wert je Master (StemSnap beim Export)
function stemsSect(p, m, i) {
  const SD = p.stemDefs || []; if (!SD.length) return sect('Stems', '<button class="pbtn add" data-stem-add="v" title="Add a stem (click its arrow to switch vertical / horizontal)">+</button>') + '<div class="fiGrid">' + mf(i, 'Vertical Stem', 'stemV', m.stemV ?? '') + mf(i, 'Horizontal Stem', 'stemH', m.stemH ?? '') + '</div>';
  const vals = m.stemValues || p.stemValues || []; const iH = SD.findIndex((x) => x.horizontal), iV = SD.findIndex((x) => !x.horizontal);
  const val = (k) => (k === iH && m.stemH != null ? m.stemH : k === iV && m.stemV != null ? m.stemV : vals[k] ?? '');
  return sect('Stems', '<button class="pbtn add" data-stem-add="v" title="Add a stem (click its arrow to switch vertical / horizontal)">+</button>') + '<div class="fiTable stems">' +
    SD.map((st, k) => '<div class="fiTr"><span class="pill" title="' + (st.horizontal ? 'Horizontal stem' : 'Vertical stem') + (st.filter ? ' · ' + esc(st.filter) : '') + '"><button class="stemDir" data-stem-dir="' + k + '" title="' + (st.horizontal ? 'Horizontal – click for vertical' : 'Vertical – click for horizontal') + '">' + (st.horizontal ? '⇕' : '⇔') + '</button><input class="stemName" data-stem-name="' + k + '" value="' + esc(st.name) + '" spellcheck="false"></span><input data-m="' + i + '" data-f="stem:' + k + '" value="' + esc(val(k)) + '"><button class="pbtn' + (st.filter ? ' on' : '') + '" data-stem-scope="' + k + '" title="' + (st.filter ? 'Only for: ' + esc(st.filter) : 'Limit this stem to some glyphs') + '">⋯</button><button class="pbtn" data-stem-del="' + k + '" title="Remove this stem (all masters)">−</button></div>').join('') + '</div>';
}
const multi = (p) => (p.masters || []).length > 1 && (p.axes || []).length > 0;
function cpSect(p) {
  const rows = cpRows(p); let h = sect('Custom Parameters', '<button class="pbtn add" data-cp-add title="Add parameter">+</button>') +
    (rows.length ? '<div class="fiTable cp">' + rows.map((r, k) => { const c = cpOf(r.n); return '<div class="fiTr' + (r.off ? ' off' : '') + (cpRowSel.has(k) ? ' sel' : '') + '" data-cprow="' + k + '" tabindex="-1"><span class="cpName" title="' + esc(c ? c.d : 'Parameter from the file') + '">' + esc(r.n) + (c && c.fx ? '' : ' <em title="Saved in the file; Ductus does not apply it on export yet">saved only</em>') + '</span>' + (c && c.t === 'bool' ? '<span class="cpBool"><input type="checkbox" data-cpbool data-cp="' + esc(r.n) + '"' + (r.idx != null ? ' data-cpi="' + r.idx + '"' : '') + (r.v && +r.v !== 0 && r.v !== 'false' ? ' checked' : '') + ' title="Yes / No"></span>' : c && c.t === 'master' ? '<select data-cp="' + esc(r.n) + '"' + (r.idx != null ? ' data-cpi="' + r.idx + '"' : '') + ' title="Choose a master">' + P().masters.map((q) => '<option value="' + esc(q.name) + '"' + (String(r.v) === q.name ? ' selected' : '') + '>' + esc(q.label || q.name) + '</option>').join('') + (P().masters.some((q) => q.name === String(r.v)) ? '' : '<option selected value="' + esc(cpText(r.v)) + '">' + esc(cpText(r.v)) + '</option>') + '</select>' : '<input data-cp="' + esc(r.n) + '"' + (r.idx != null ? ' data-cpi="' + r.idx + '"' : '') + ' value="' + esc(cpText(r.v)) + '" spellcheck="false"' + (r.n === 'Virtual Master' ? ' readonly class="cpVm" title="Click to set the axis coordinates"' : r.n === 'Color Palettes' ? ' readonly class="cpVm" title="Click to edit the color palettes"' : '') + '>') + '<input type="checkbox" ' + (r.idx != null ? 'data-cpon="' + r.idx + '"' : 'data-cponk="' + esc(r.n) + '"') + (r.off ? '' : ' checked') + ' title="Active (uncheck to keep the parameter without using it)">' + (IMPORT_PARAMS.has(r.n) ? '<button class="pbtn" data-cp-file title="Choose the .glyphs file (it is remembered for export)">Choose…</button>' : '') + (c && (c.t === 'bool' || c.t === 'master' || c.t === 'num') ? '' : '<button class="pbtn" data-cp-edit title="Edit in a larger field">…</button>') + '<button class="pbtn" data-cp-del="' + esc(r.n) + '"' + (r.idx != null ? ' data-cpi="' + r.idx + '"' : '') + ' title="Remove">−</button></div>'; }).join('') + '</div>' : '<div class="hint">No custom parameters' + (cpScope === 'm' ? ' for this master' : cpScope === 'i' ? ' for this instance' : '') + '. Click + to add one; the list explains each.</div>');
  if (cpPick === 'cp') h += '<div class="fiPick cpPop"><input id="cpSearch" placeholder="Search parameters…" spellcheck="false"><div class="fiPickList" id="cpList"></div></div>';
  return h;
}
function mastersPage(p) {
  const ax = p.axes || []; selM = Math.min(selM, p.masters.length - 1); const i = selM, m = p.masters[i]; const z = zonesOf(p, m.name); const hk = fiHooks.masterSects.map((f) => f(p, m, i));
  const side = sideList(p.masters.map((x) => ({ name: x.label || x.name, icon: fiHooks.masterListIcon ? fiHooks.masterListIcon(x.name) : '', sub: ax.map((a, k) => a.tag + ' ' + ((x.locs || [x.loc])[k] ?? x.loc)).join(' · ') })), i, 'sel-m',
    '<div class="fiMenuWrap up"><button class="pbtn" data-add-m-menu title="Add">+</button>' + (cpPick === 'mast' ? '<div class="fiMenu"><button data-add-m>Add Master</button><button data-add-m-font>Add Other Font…</button><button data-dup-m="' + i + '">Duplicate Selected</button></div>' : '') + '</div><button class="pbtn" data-del-m="' + i + '" ' + (p.masters.length < 2 ? 'disabled' : '') + ' title="Remove selected master">−</button><span class="fiCount">' + (i + 1) + ' of ' + p.masters.length + '</span>');
  const SMM = p.stdMetricMeta || {}; /* Handbuch: Name und Geltungsbereich gehören zur Zeile selbst */
  const metric = (k, label) => (SMM[k] && SMM[k].hidden ? '' : '<div class="fiTr"><input data-m="' + i + '" data-f="' + k + '" value="' + esc(k === 'baseline' ? 0 : m[k] ?? p[k]) + '"' + (k === 'baseline' ? ' disabled' : '') + ' title="Position"><input data-m="' + i + '" data-f="z_' + k + '" value="' + esc(z[k]) + '" title="Overshoot (alignment zone)"><span class="pill metEdit" data-met-edit="' + k + '" title="Click to edit type, name and the glyphs this metric applies to' + (SMM[k] && SMM[k].filter ? ' · only for: ' + esc(SMM[k].filter) : '') + '">' + esc((SMM[k] && SMM[k].name) || label) + (SMM[k] && SMM[k].filter ? ' <span class="metScope">⌖</span>' : '') + '</span></div>');
  const main = '<div class="fiMain">' + sect('Master') + '<div class="fiGrid fiMName">' + (fiHooks.masterIcon ? fiHooks.masterIcon(p, m, i) : '') + mf(i, 'Master Name', 'name', m.label || m.name, true) + '</div>' +
    sect('Axes Coordinates') + '<div class="fiGrid">' + ax.map((a, k) => mf(i, a.name + ' <i>' + esc(a.tag) + '</i>', 'loc' + k, (m.locs || [m.loc])[k] ?? m.loc)).join('') + '</div>' + (multi(p) ? '<div class="fiGrid ext">' + ax.map((a, k) => '<label class="fi"><span>External ' + esc(a.tag) + '</span><input data-m="' + i + '" data-f="ext' + k + '" value="' + esc((m.ext || {})[a.name] ?? '') + '" placeholder="' + esc((m.locs || [m.loc])[k] ?? m.loc) + '" title="Value the user sees (Axis Location). Empty = same as the design value." spellcheck="false"></label>').join('') + '</div>' : '') +
    sect('Metrics', '<button class="pbtn add" data-met-add title="Add a metric (it appears under Other Metrics)">+</button>') + '<div class="fiTable met"><div class="fiTh"><span>Position</span><span>Overshoot</span><span></span></div>' + ZONE_KEYS.map(([k]) => metric(k, ZL[k])).join('') +
    '<div class="fiTr"><input data-m="' + i + '" data-f="italicAngle" value="' + esc(m.italicAngle ?? p.italicAngle ?? 0) + '"><span></span><span class="pill">Italic Angle</span></div></div>' +
    hk.filter((h) => !/ttzSect/.test(h)).join('') + stemsSect(p, m, i) + /* Reihenfolge wie Glyphs: Metrics, Stems, Custom Parameters, Number Values; Ductus-Eigenes (TrueType Zones) danach */
    cpSect(p) +
    numbersSect(p, m) +
    hk.filter((h) => /ttzSect/.test(h)).join('') +
    '<div class="hint">Overshoots also define the PostScript alignment zones. “Duplicate” copies all outlines – e.g. as a start for a bold master.</div></div>';
  return '<div class="fiSplit">' + side + main + '</div>';
}
function instancesPage(p) {
  const ax = p.axes || []; const L = p.instances || []; selI = Math.min(selI, Math.max(0, L.length - 1));
  const VS = p.vfSettings || []; if (selVF >= VS.length) selVF = -1; const isVF = selVF >= 0;
  /* Handbuch: Kachel „n“ je Export (Strichstärke nach Weight Class), inaktive grau; Variable-Font-Einstellungen als eigene Einträge */
  const nTile = (x) => '<i class="fiN" style="font-weight:' + Math.max(100, Math.min(900, Math.round((x.weightClass ?? 400) / 100) * 100)) + (x.isItalic ? ';font-style:italic' : '') + '">n</i>';
  const vfItems = VS.map((v, k) => '<button data-sel-vf="' + k + '" class="' + (isVF && k === selVF ? 'on' : '') + (v.active === false ? ' off' : '') + '"><span class="fiLIcon"><i class="fiN fiVF">VF</i></span><b>' + esc(v.name || 'Variable') + '</b><em>Variable Font Setting</em></button>').join('');
  const total = L.length + VS.length, cur = isVF ? L.length + selVF : selI;
  const side = sideList(L.map((x) => ({ name: x.name, sub: String(x.weightClass ?? 400), icon: nTile(x), off: x.exports === false })), isVF ? -1 : selI, 'sel-i',
    '<div class="fiMenuWrap up"><button class="pbtn" data-add-i-menu title="Add">+</button>' + (cpPick === 'inst' ? '<div class="fiMenu"><button data-add-i>Add Instance</button><button data-add-i-each>Add Instance for each Master</button><button data-add-vf>Add Variable Font Setting</button>' + (L.length ? '<hr><button data-dup-i="' + selI + '">Duplicate Selected</button><button data-inst-master="' + selI + '">Instance as Master</button>' : '') + '</div>' : '') + '</div><button class="pbtn" ' + (isVF ? 'data-del-vf="' + selVF + '"' : 'data-del-i="' + selI + '" ' + (L.length ? '' : 'disabled')) + ' title="Remove selected">−</button><span class="fiCount">' + (total ? (cur + 1) + ' of ' + total : '') + '</span>', vfItems);
  if (isVF) return '<div class="fiSplit">' + side + vfPage(p, selVF) + '</div>';
  if (!L.length) return '<div class="fiSplit">' + side + '<div class="fiMain"><div class="hint">No exports yet. Click + to add an instance, or one for each master.</div></div></div>';
  const i = selI, x = L[i];
  const sel = (f, list, v) => '<select data-inst="' + i + '" data-f="' + f + '">' + list.map(([n, l]) => '<option value="' + n + '"' + (+v === n ? ' selected' : '') + '>' + n + ': ' + l + '</option>').join('') + '</select>';
  const main = '<div class="fiMain">' + sect('Instance') + '<label class="chk"><input type="checkbox" data-inst="' + i + '" data-f="exports"' + (x.exports !== false ? ' checked' : '') + '> Active (exported)</label><div class="fiGrid">' + inf(i, 'Style Name', 'name', x.name, true) +
    '<label class="fi"><span>Weight Class</span><span class="fiCombo"><input class="fiNum" title="Pick a value or type any number from 1 to 1000" data-inst="' + i + '" data-f="weightClass" value="' + esc(x.weightClass ?? 400) + '" inputmode="numeric"><button class="fiAxPop" data-wc-pop title="Weight classes">▾</button>' + (cpPick === 'wc' ? '<div class="fiMenu">' + WEIGHTS.map(([n, l]) => '<button data-wc-set="' + n + '"' + (+(x.weightClass ?? 400) === n ? ' class="on"' : '') + '>' + n + ' <span class="muted">' + esc(l) + '</span></button>').join('') + '</div>' : '') + '</span></label><label class="fi"><span>Width Class</span>' + sel('widthClass', WIDTHS, x.widthClass ?? 5) + '</label></div>' +
    sect('Axes Coordinates') + '<div class="fiGrid">' + ax.map((a, k) => inf(i, a.name + ' <i>' + esc(a.tag) + '</i>', 'loc' + k, (x.locs || [x.loc])[k] ?? x.loc)).join('') + '</div>' + (multi(p) ? '<div class="fiGrid ext">' + ax.map((a, k) => '<label class="fi"><span>External ' + esc(a.tag) + '</span><input data-inst="' + i + '" data-f="ext' + k + '" value="' + esc((x.ext || {})[a.name] ?? '') + '" placeholder="' + esc((x.locs || [x.loc])[k] ?? x.loc) + '" title="Value the user sees (Axis Location). Empty = same as the design value." spellcheck="false"></label>').join('') + '</div>' : '') +
    sect('Style Linking') + '<div class="fiLink"><label class="chk"><input type="checkbox" data-inst="' + i + '" data-f="isBold"' + (x.isBold ? ' checked' : '') + '> Bold</label><label class="chk"><input type="checkbox" data-inst="' + i + '" data-f="isItalic"' + (x.isItalic ? ' checked' : '') + '> Italic</label><span>of</span><input data-inst="' + i + '" data-f="linkStyle" value="' + esc(x.linkStyle || '') + '" placeholder="e.g. Regular" list="fiStyles"><datalist id="fiStyles">' + L.filter((y) => y !== x).map((y) => '<option value="' + esc(y.name) + '">').join('') + '</datalist></div>' +
    '<div class="hint">Style linking tells Windows apps which style the Bold and Italic buttons switch to.</div>' +
    '</div>';
  return '<div class="fiSplit">' + side + main.replace(/<\/div>$/, '') + cpSect(p) + instPreview(L.length) + '</div></div>';
}
// Exports + › Instance as Master: new master at the instance's position, outlines interpolated (as in Glyphs)
async function instanceAsMaster(p, k) { const x = (p.instances || [])[k]; if (!x) return; const { interpolateGlyph, masterLocs } = await import('./layers.js');
  const locs = masterLocs(x); const m = clone(p.masters[0]); let n = x.name || 'Instance', c = 2; while (p.masters.some((q) => q.name === n)) n = (x.name || 'Instance') + ' ' + c++;
  m.name = n; m.loc = locs[0]; m.locs = locs.length > 1 ? locs.slice() : undefined; delete m.id; p.masters.push(m); let bad = 0;
  for (const g of app.font.glyphs) { const r = interpolateGlyph(g.name, locs); if (!r) continue; if (r.incompatible) bad++; const L = clone(r.layer); delete L.meta; delete L.assoc; g.layers[n] = L; }
  for (const e of p.kerning || []) if (e.mv) { const vals = p.masters.slice(0, -1).map((q) => e.mv[q.name] ?? e.value ?? 0); const ls = p.masters.slice(0, -1).map(masterLocs); let best = 0, d0 = Infinity; ls.forEach((l, i) => { const d = l.reduce((a, v, j) => a + Math.abs(v - locs[j]), 0); if (d < d0) { d0 = d; best = i; } }); e.mv[n] = vals[best]; }
  selM = p.masters.length - 1; render(); changed('font'); toast('Master “' + n + '” added from the instance' + (bad ? '; ' + bad + ' glyphs were not compatible and copy the nearest master' : '') + '.', 'ok'); }
// Text sample of the selected instance (as in Glyphs, below the instance settings)
let instTxt = 'AangE';
function instPreview(n) { return n ? '<div class="instPrevWrap">' + sect('Preview') + '<div class="instPrev"><input id="instPrevTxt" value="' + esc(instTxt) + '" spellcheck="false" title="Sample text"><canvas id="instPrevCv" height="120"></canvas></div></div>' : ''; }
async function drawInstPreview() {
  const cv = root && root.querySelector('#instPrevCv'); if (!cv) return; const x = (P().instances || [])[selI]; if (!x) return;
  const { glyphAt } = await import('./vfpreview.js'); const { masterLocs } = await import('./layers.js'); const { tracePath } = await import('./geom.js');
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 600, H = 120; cv.width = W * dpr; cv.height = H * dpr; const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const p = P(), upm = +p.unitsPerEm || 1000, sc = (H * 0.62) / upm, base = H * 0.78, locs = masterLocs(x); let px = 12;
  ctx.fillStyle = '#1d2a44'; const path = new Path2D(); let bad = false;
  /* Instanz-Parameter „Instance Preview“: Glyphennamen (oder Zeichen) statt des Probetexts */
  const ipv = ((x.customParams || []).find((c) => c && !c.disabled && c.name === 'Instance Preview') || {}).value;
  const seq = ipv != null && ipv !== '' ? [].concat(ipv).flatMap((v) => String(v).split(/[\s,]+/)).filter(Boolean).map((t) => (app.font.glyph(t) ? { n: t } : [...t].map((c) => ({ c })))).flat() : [...instTxt].map((c) => ({ c }));
  { const inp = root.querySelector('#instPrevTxt'); if (inp) { const fromP = ipv != null && ipv !== ''; inp.disabled = fromP; inp.title = fromP ? 'Set by the custom parameter “Instance Preview”' : 'Sample text'; if (fromP) inp.value = seq.map((q) => (q.n ? '/' + q.n + ' ' : q.c)).join('').trim(); else if (inp.value !== instTxt) inp.value = instTxt; } }
  for (const it of seq) { const nm = it.n || app.font.glyphForChar(it.c); const g = app.font.glyph(nm) ? glyphAt(nm, locs) : null; if (!g) { px += upm * 0.3 * sc; continue; } if (g.incompatible) bad = true;
    const ox = px; for (const P2 of g.paths) tracePath(path, P2, (q) => [ox + q[0] * sc, base - q[1] * sc]); px += (g.width || 0) * sc; if (px > W) break; }
  ctx.fill(path, 'nonzero'); cv.title = bad ? 'Some glyphs are not compatible between masters; the nearest master is shown' : '';
}
// Variable Font Settings (Exports +): one variable font file per setting, with its own name and custom parameters
function vfPage(p, k) { const v = p.vfSettings[k];
  return '<div class="fiMain">' + sect('Variable Font Setting') + '<label class="chk"><input type="checkbox" data-vf="' + k + '" data-f="active"' + (v.active !== false ? ' checked' : '') + '> Active (exported)</label><div class="fiGrid"><label class="fi wide"><span>Name</span><input data-vf="' + k + '" data-f="name" value="' + esc(v.name || '') + '" placeholder="e.g. Regular" spellcheck="false"></label></div>' +
    '<div class="fiActsL"><button class="pbtn" data-vfmap="' + k + '" title="Axis Mappings for this variable font">Axis Mappings…</button></div>' + cpSect(p) + '<div class="hint">Each active setting exports its own variable font (File › Export › Variable).</div></div>'; }
function vfSection(p) {
  const vs = p.vfSettings || []; if (!vs.length) return '';
  return sect('Variable Font Settings') + vs.map((v, k) => '<div class="vfCard"><span class="vfTag">VF</span><label class="chk"><input type="checkbox" data-vf="' + k + '" data-f="active"' + (v.active !== false ? ' checked' : '') + '> Active</label><input data-vf="' + k + '" data-f="name" value="' + esc(v.name || '') + '" placeholder="Name" spellcheck="false"><button class="pbtn" data-del-vf="' + k + '" title="Remove">−</button><button class="pbtn" data-vfmap="' + k + '" title="Axis Mappings only for this variable font">Mappings…' + ((v.customParams || []).some((c) => c.name === 'Axis Mappings') ? ' ✓' : '') + '</button>' +
    '<textarea data-vf="' + k + '" data-f="params" rows="2" spellcheck="false" placeholder="Custom parameters, one per line: Variable Font File Name = MyFont-VF">' + esc((v.customParams || []).filter((c) => !(c.value && typeof c.value === 'object' && !Array.isArray(c.value))).map((c) => c.name + ' = ' + (Array.isArray(c.value) ? c.value.join(', ') : c.value)).join('\n')) + '</textarea></div>').join('') +
    '<div class="hint">Each active setting exports its own variable font (File › Export › Variable).</div>';
}
// Features: Liste links aus dem Code (Prefix/Klassen/Features), Klick springt zur Zeile
function feaIndex(code) {
  const out = []; (code || '').split('\n').forEach((l, i) => { let m;
    if ((m = /^\s*feature\s+([A-Za-z0-9_]{1,4})\s*\{/.exec(l))) out.push({ kind: 'Features', name: m[1], line: i + 1 });
    else if ((m = /^\s*(@[\w.\-]+)\s*=/.exec(l))) out.push({ kind: 'Classes', name: m[1], line: i + 1 });
    else if ((m = /^\s*(languagesystem|lookup|markClass|table)\b\s*([^\s;{]*)/.exec(l)) && !/^\s*lookup\s+\w+\s*;/.test(l)) out.push({ kind: 'Prefix', name: m[1] + (m[2] ? ' ' + m[2] : ''), line: i + 1 });
  }); return out;
}
function featuresPage(p) {
  const idx = feaIndex(p.features); const grp = (k) => '<div class="fiGrpT">' + k + '</div>' + (idx.filter((x) => x.kind === k).map((x) => '<button data-fea-line="' + x.line + '"><b>' + esc(x.name) + '</b><em>line ' + x.line + '</em></button>').join('') || '<div class="fiGrpE">none</div>');
  return '<div class="fiSplit"><aside class="fiSide"><div class="fiSideList">' + grp('Prefix') + grp('Classes') + grp('Features') + '</div><div class="fiSideBar"><button class="pbtn" data-fea-add="feature" title="Add a feature">+ Feature</button><button class="pbtn" data-fea-add="class" title="Add a class">+ Class</button></div></aside><div class="fiMain">' +
    chk('autoFeatures', p.autoFeatures !== false, 'Generate features automatically', 'kern, mark, liga, case, numbers … are generated from glyph names and anchors on export') +
    '<div class="feaWrap"><pre class="feaNums" id="feaNums"></pre><textarea id="feaCode" data-k="features" spellcheck="false" wrap="off">' + esc(p.features || '') + '</textarea></div><div class="fiActs"><span id="feaOut" class="muted"></span><button class="btn" id="feaUpdate" title="Refresh the list on the left">Update</button><button class="btn primary" id="feaCheck">Compile</button></div><ul id="feaErr" class="feaErr"></ul></div></div>';
}
const HELP = {
  font: ['<b>Family name, designer, version and date</b> describe the whole family and end up in the name table of every exported font.', '<b>Axes</b> list the design axes of a variable family. Every master gets one value per axis.', '<b>Custom Parameters</b> change the export. Pick one with “+”, the description on the right says what it does; the checkbox in front of a row switches it off without deleting it.'],
  masters: ['Each <b>master</b> is one drawn style, for example Light and Bold. Metrics, alignment zones, stems and axis values belong to the master.', 'Overshoots are the extra height of round letters; Ductus shows them as light blue zones in the Edit view.', 'Custom Parameters here apply only to this master.'],
  instances: ['<b>Exports</b> are the fonts that come out of File › Export. Static instances get a weight and width class; their axis values place them between the masters.', '<b>Variable Font Settings</b> (“+” menu) describe one variable font each; their parameters only apply to that variable export.', 'Uncheck “Active” to skip an instance on export.'],
  features: ['The OpenType code on the right is compiled on export. Rows marked “# Automatic Code” are rebuilt from glyph names and anchors whenever you press Update.', '“+ Feature” offers the usual feature tags with search, “+ Class” the automatic classes such as Uppercase or Lowercase.', 'Compile shows errors with their line; click an error to jump there.'],
  other: ['<b>Grid</b> sets the step that points snap to; Subdivision makes finer steps inside one unit.', '<b>Keyboard Increment</b> is how far the arrow keys move a selection, with Shift and Ctrl.', '<b>Use Custom Naming</b> keeps glyph names exactly as typed instead of the automatic nice names.'],
  notes: ['Free notes about the font. They are saved in the file and never exported.']
};
function otherPage(p) { /* Reihenfolge wie Glyphs 4 (Other Settings); Ductus-eigene Optionen am Ende */
  return sect('Grid Spacing & Subdivision') + '<div class="fiGrid">' + field('Grid Spacing', 'gridSpacing', p.gridSpacing ?? 1, { num: true, hint: '1 = whole units; 0 = no grid' }) + field('Subdivision', 'gridSubdivision', p.gridSubdivision ?? 1, { num: true, hint: 'Finer steps inside one grid unit' }) + '</div>' +
    sect('Keyboard Increments') + '<div class="fiGrid">' + field('Arrow keys', 'nudgeStep', p.nudgeStep ?? 1, { num: true }) + field('with Shift', 'shiftStep', p.shiftStep ?? 10, { num: true }) + field('with Ctrl', 'bigStep', p.bigStep ?? 100, { num: true }) + '</div>' +
    sect('Names & Order') + chk('productionNames', !!p.productionNames, 'Use Custom Naming', 'Glyph names stay exactly as typed; no automatic nice names') + chk('autoAlignOff', p.autoAlign === false, 'Disable Automatic Alignment') + chk('keepAlternatesNext', !!p.keepAlternatesNext, 'Keep Alternates Next to Base Glyph') +
    sect('File') + '<div class="fiGrid"><label class="fi"><span>File Format Version</span><select id="fiFormat" data-k="fileFormat" title="Format used when saving the .glyphs file">' + [[2, 'Version 2'], [3, 'Version 3'], [4, 'Version 4']].map(([v, l]) => '<option value="' + v + '"' + ((+p.fileFormat || 3) === v ? ' selected' : '') + '' + '>' + l + '</option>').join('') + '</select></label>' + '<label class="fi"><span>Font Type</span><select data-k="fontType"><option value="default"' + (p.fontType !== 'variable' ? ' selected' : '') + '>Default</option><option value="variable"' + (p.fontType === 'variable' ? ' selected' : '') + '>Variable</option></select></label></div>' +
      '<div class="hint">' + ((+p.fileFormat || 3) === 4 ? 'All features are stored. Glyphs 3 cannot open version 4 files.' : +p.fileFormat === 2 ? 'Glyphs 2 format: brackets with a range or several axes, right-to-left kerning, variable font settings and other newer features are not stored.' : 'Files from older versions stay in their compatible format; choose “Version 4” to store all features. New files are created in version 3.') + '</div>' +
    sect('More in Ductus') + chk('previewRemoveOverlap', !!p.previewRemoveOverlap, 'Preview Remove Overlap in Edit view') + '<div class="fiGrid">' + field('Default Overshoot', 'overshoot', p.overshoot ?? '', { num: true, hint: 'Used where a master has no own overshoots' }) + field('Italic Angle', 'italicAngle', p.italicAngle ?? 0, { num: true, hint: 'Fallback for masters without their own angle' }) + '</div>' +
    chk('removeOverlap', p.removeOverlap !== false, 'Remove overlaps on export') + chk('psHinting', p.psHinting !== false, 'PostScript hinting on export');
}
/* Rückgängig im offenen Font-Info-Fenster (Strg+Z / Strg+Umschalt+Z): jede Aktion ist ein Schritt, auch gelöschte Einträge und Parameter kommen zurück */
const fiHist = { undo: [], redo: [], last: null };
function fiCheckpoint() { if (!root || root.hidden || fiHist.last == null) return; const cur = JSON.stringify(app.font.project); if (cur === fiHist.last) return; fiHist.undo.push(fiHist.last); if (fiHist.undo.length > 100) fiHist.undo.shift(); fiHist.redo = []; fiHist.last = cur; }
function fiRestore(st) { const p = app.font.project; for (const k of Object.keys(p)) delete p[k]; Object.assign(p, JSON.parse(st)); fiHist.last = st; selM = Math.min(selM, p.masters.length - 1); selI = Math.max(0, Math.min(selI, (p.instances || []).length - 1)); cpRowSel.clear(); changed('font'); render(); }
function fiUndo(redo) { fiCheckpoint(); const from = redo ? fiHist.redo : fiHist.undo, to = redo ? fiHist.undo : fiHist.redo; if (!from.length) { toast(redo ? 'Nothing to redo.' : 'Nothing to undo in Font Info.', 'warn', 1200); return; } to.push(fiHist.last); fiRestore(from.pop()); }
function render() {
  if (fiHist.last != null) setTimeout(fiCheckpoint, 0);
  const p = P(); let body = ''; cpScope = page === 'masters' ? 'm' : page === 'instances' ? (selVF >= 0 && (p.vfSettings || [])[selVF] ? 'vf' : 'i') : 'font';
  const fa = document.activeElement; const keepFocus = root && fa && root.contains(fa) ? (fa.closest('.fiSideList') ? 'side' : fa.closest('.fiTable.cp') ? 'cp' : null) : null;
  const ck = page + ':' + (page === 'masters' ? selM : page === 'instances' ? selI : ''); if (ck !== cpRowKey) { cpRowKey = ck; cpRowSel.clear(); }
  if (page === 'font') body = fontPage(p);
  else if (page === 'masters') body = mastersPage(p);
  else if (page === 'instances') body = instancesPage(p);
  else if (page === 'features') body = featuresPage2(p, chk);
  else if (page === 'other') body = otherPage(p);
  else if (page === 'notes') body = sect('Notes') + '<div class="fiNotesWrap"><pre class="fiNotesHL" aria-hidden="true"></pre><textarea class="fiNotes" data-k="note" placeholder="Notes about this font – saved in the file." spellcheck="true">' + esc(p.note || '') + '</textarea></div>';
  const split = page === 'masters' || page === 'instances' || page === 'features';
  root.innerHTML = '<div class="shBox fiWin" tabindex="-1"><header class="fiHead"><div class="shTitle fiTitle"><b>' + esc(app.fileName || 'Untitled') + '</b><span>' + esc(p.familyName || 'Font') + ' · Font Info' + (isDirty() ? ' — Edited' : '') + '</span></div><nav class="shTabs" role="tablist">' + PAGES.map(([id, l]) => '<button role="tab" data-page="' + id + '" class="' + (id === page ? 'on' : '') + '">' + l + '</button>').join('') + '</nav><div class="fiHeadR"><button class="shClose" title="Close (Esc)">Done</button></div></header><div class="shBody' + (split ? ' split' : '') + '">' + body + '</div><button class="fiHelp fiHelpBR" id="fiHelp" title="Help for this tab">?</button></div>';
  bind(); placeFi(); if (page === 'notes') notesHL(); if (fiActive && !root.contains(document.activeElement)) root.querySelector('.shBox')?.focus({ preventScroll: true });
  if (page === 'features') { syncNums(); if (feaView.z >= 0) showNoteBar(p, viewTag(p.features || '')); const ta = root.querySelector('#feaCode'); if (ta) enhanceFeaEditor(ta, { names: () => app.font.glyphs.map((g) => g.name), classes: () => [...new Set([...((P().features || '').matchAll(/(@[\w.\-]+)\s*=/g))].map((m) => m[1]))], check: () => checkFea() }); }
  if (cpPick === 'cp') { cpListRender(''); const pop = root.querySelector('.cpPop'), btn = root.querySelector('[data-cp-add]'), box = root.querySelector('.shBox'); if (pop && btn && box) { const b = btn.getBoundingClientRect(), r = box.getBoundingClientRect(); pop.style.top = Math.min(b.bottom - r.top + 4, r.height - 320) + 'px'; pop.style.left = Math.max(12, Math.min(b.left - r.left - 380, r.width - 460)) + 'px'; root.querySelector('#cpSearch')?.focus(); } }
  if (page === 'instances') drawInstPreview();
  if (page === 'masters' && multi2.m.size > 1) markMultiValues(p);
  /* Glyphs-Listen: nach dem Neuzeichnen bleibt die Tastatur in der Liste (Strg+A, Entf) */
  if (keepFocus === 'side') root.querySelector('.fiSideList button.on')?.focus(); else if (keepFocus === 'cp') root.querySelector('.fiTable.cp .fiTr.sel')?.focus();
}
/* Handbuch: Werte, die sich bei den gewählten Mastern unterscheiden, grau „Multiple Values“ */
function markMultiValues(p) {
  const keep = selM; const vals = new Map(); const tmp = document.createElement('div');
  for (const j of multi2.m) { selM = j; tmp.innerHTML = mastersPage(p); tmp.querySelectorAll('.fiMain input[data-m][data-f]').forEach((x) => { const k = x.dataset.f; if (!vals.has(k)) vals.set(k, new Set()); vals.get(k).add(x.type === 'checkbox' ? String(x.checked) : x.value); }); }
  selM = keep; root.querySelectorAll('.fiMain input[data-m][data-f]').forEach((x) => { const v = vals.get(x.dataset.f); if (x.dataset.f !== 'name' && v && v.size > 1) { x.value = ''; x.placeholder = 'Multiple Values'; x.classList.add('fiMulti'); } });
}
function cpListRender(q, descOnly) {
  const el = root.querySelector('#cpList'); if (!el) return; const p = P(); const has = new Set(cpRows(p).map((r) => r.n)); const qq = q.toLowerCase();
  const list = cpListOf().filter((c) => !qq || c.n.toLowerCase().includes(qq) || c.d.toLowerCase().includes(qq));
  // like Glyphs: names on the left, the description of the selected one on the right, Add below (double-click adds too)
  if (!list.some((c) => c.n === cpSel)) cpSel = (list.find((c) => !has.has(c.n)) || list[0] || {}).n || null;
  const own = q && !cpListOf().some((c) => c.n.toLowerCase() === qq); const sc = cpOf(cpSel);
  const descHTML = (sc ? '<b>' + esc(sc.n) + '</b><em>' + esc(sc.d) + '</em>' + (sc.fx ? '<div class="hint">Takes effect on export.</div>' : '<div class="hint">Saved in the file; Ductus does not apply it on export yet.</div>') + '<button class="pbtn primary" data-cp-pick="' + esc(sc.n) + '"' + (has.has(sc.n) ? ' disabled' : '') + '>Add</button>' : '<em>' + (own ? 'Own parameter, saved in the file.' : 'No parameter found.') + '</em>');
  if (descOnly) { const d = el.querySelector('.cpDesc'); if (d) { d.innerHTML = descHTML; return; } }
  el.innerHTML = '<div class="cpCols"><div class="cpNames">' + list.map((c) => '<button data-cp-sel="' + esc(c.n) + '" class="' + (c.n === cpSel ? 'on' : '') + '"' + (has.has(c.n) ? ' disabled' : '') + '>' + esc(c.n) + (c.fx ? '' : ' <i>saved only</i>') + '</button>').join('') + (own ? '<button data-cp-pick="' + esc(q) + '" data-own="1">Add own “' + esc(q) + '”</button>' : '') + '</div>' +
    '<div class="cpDesc">' + (sc ? '<b>' + esc(sc.n) + '</b><em>' + esc(sc.d) + '</em>' + (sc.fx ? '<div class="hint">Takes effect on export.</div>' : '<div class="hint">Saved in the file; Ductus does not apply it on export yet.</div>') + '<button class="pbtn primary" data-cp-pick="' + esc(sc.n) + '"' + (has.has(sc.n) ? ' disabled' : '') + '>Add</button>' : '<em>' + (own ? 'Own parameter, saved in the file.' : 'No parameter found.') + '</em>') + '</div></div>';
  const s = root.querySelector('#cpSearch'); if (s && document.activeElement !== s) s.focus();
}
function scaleTo(newUpm) {
  const p = P(); const old = +p.unitsPerEm || 1000; if (!(newUpm > 0) || newUpm === old) return; const f = newUpm / old; const g = +p.gridSpacing || 0;
  const R = (v) => (g > 0 ? Math.round(v * f / g) * g : Math.round(v * f * 100) / 100); const Rp = (q) => [R(q[0]), R(q[1])];
  const layer = (L) => { if (!L) return; L.width = R(L.width); for (const P2 of L.paths || []) for (const q of P2.pts) { q.a = Rp(q.a); q.l = Rp(q.l); q.r = Rp(q.r); } for (const c of L.components || []) { c.x = R(+c.x || 0); c.y = R(+c.y || 0); } for (const a of L.anchors || []) { a.x = R(a.x); a.y = R(a.y); } for (const gd of L.guides || []) { gd.x = R(gd.x); gd.y = R(gd.y); } if (L.background) layer(L.background); };
  for (const gl of app.font.glyphs) { for (const m in gl.layers) layer(gl.layers[m]); for (const m in gl.extraLayers || {}) { const X = gl.extraLayers[m]; if (X && X.paths) layer(X); } }
  const Rn = (v) => Math.round(v * f);
  for (const k of ['ascender', 'descender', 'capHeight', 'xHeight', 'overshoot', 'stemV', 'stemH']) if (typeof p[k] === 'number' || (p[k] !== undefined && p[k] !== '' && !isNaN(+p[k]))) p[k] = Rn(+p[k]);
  for (const m of p.masters) { for (const k of ['ascender', 'descender', 'capHeight', 'xHeight', 'stemV', 'stemH', 'overshoot']) if (m[k] !== undefined && m[k] !== '') m[k] = Rn(+m[k]); if (m.zones) for (const k in m.zones) m.zones[k] = Rn(+m.zones[k]); }
  for (const kp of p.kerning || []) { if (typeof kp.value === 'number') kp.value = Rn(kp.value); if (kp.mv) for (const m in kp.mv) kp.mv[m] = Rn(+kp.mv[m]); }
  p.unitsPerEm = newUpm; app.font.reindex && app.font.reindex(); app.font.touch && app.font.touch();
  toast('Font scaled from ' + old + ' to ' + newUpm + ' units per em.', 'ok');
}
const METF = new Set(['ascender', 'descender', 'capHeight', 'xHeight', 'italicAngle']);
const NUMK = new Set(['unitsPerEm', 'gridSpacing', 'gridSubdivision', 'nudgeStep', 'shiftStep', 'bigStep', 'overshoot', 'italicAngle']);
export function mergeOtherFont(f2, only) { const p = P(); let added = 0, missing = 0;
  for (const m2 of f2.project.masters) { if (only && !only.includes(m2.name)) continue; const m = clone(m2); let n = m.name, k = 2; while (p.masters.some((x) => x.name === n)) n = m2.name + ' ' + k++; m.name = n; p.masters.push(m); added++;
    for (const g2 of f2.glyphs) { const L = g2.layers[m2.name]; if (!L) continue; const g = app.font.glyph(g2.name); if (g) g.layers[n] = clone(L); else missing++; }
    for (const k2 of f2.project.kerning || []) { const v = k2.mv ? k2.mv[m2.name] : k2.value; if (v == null) continue; const e = (p.kerning = p.kerning || []).find((x) => x.left === k2.left && x.right === k2.right); if (e) { e.mv = e.mv || {}; e.mv[n] = v; } } }
  for (const g of app.font.glyphs) for (const m of p.masters) if (!g.layers[m.name]) { const src = g.layers[p.masters[0].name]; if (src) g.layers[m.name] = clone(src); }
  selM = p.masters.length - 1; return { added, missing }; }
async function addOtherFont() {
  /* Handbuch: Liste mit den Mastern der anderen Schriften, Mehrfachwahl, OK/Cancel. Ductus hat je Fenster eine Schrift: angeboten werden die zuletzt geöffneten Dateien und „Other File…“ */
  const { loadFontFromText, readRecent, hasRecentHandle } = await import('./io.js'); const { dialog } = await import('./main.js');
  const escF = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cur = app.fileName; const names = [];
  for (const n of app.settings.recent || []) if (n !== cur && (await hasRecentHandle(n))) names.push(n);
  const fonts = []; /* {name, f2} */
  const addFont = (name, f2) => { const fi = fonts.length; fonts.push({ name, f2 }); return '<div class="aofFont"><b>' + escF(name) + '</b>' + f2.project.masters.map((m, mi) => '<label class="chk"><input type="checkbox" data-aof="' + fi + ':' + mi + '" checked> ' + escF(m.name) + '</label>').join('') + '</div>'; };
  const body = '<p class="dlgHint">Choose the masters to add to this font.</p><div class="aofList">' + names.map((n, i) => '<div data-aof-slot="' + i + '"><button class="btn sm" data-aof-file="' + i + '" title="Read this file and list its masters">' + escF(n) + ' …</button></div>').join('') + '<div data-aof-slot="o"></div></div><button class="btn sm" data-aof-other>Other File…</button>' + (names.length ? '' : '<p class="dlgHint">No recently opened files can be read directly. Choose a .glyphs file.</p>');
  const pr = dialog('Add Other Font', body, [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  const box = document.getElementById('dlgBody');
  const load = async (slot, get) => { const r = await get(); if (!r) return; let f2; try { f2 = loadFontFromText(r.text, r.name); } catch (e) { toast(String(e.message || e)); return; } slot.innerHTML = addFont(r.name, f2); };
  const pick = () => new Promise((res) => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.glyphs'; inp.onchange = async () => { const f = inp.files[0]; res(f ? { name: f.name, text: await f.text() } : null); }; inp.click(); });
  box.onclick = (e) => { const fb = e.target.closest('[data-aof-file]'); if (fb) { const n = names[+fb.dataset.aofFile]; load(fb.parentElement, () => readRecent(n)); return; }
    if (e.target.closest('[data-aof-other]')) { const s = document.createElement('div'); box.querySelector('[data-aof-slot="o"]').appendChild(s); load(s, pick); } };
  if (!names.length) box.querySelector('[data-aof-other]').click();
  const ok = await pr; if (ok !== 'ok') return; let added = 0, missing = 0; const from = [];
  fonts.forEach(({ name, f2 }, fi) => { const only = f2.project.masters.map((m, mi) => { const c = box.querySelector('[data-aof="' + fi + ':' + mi + '"]'); return c && c.checked ? m.name : null; }).filter(Boolean); if (!only.length) return; const r = mergeOtherFont(f2, only); added += r.added; missing += r.missing; from.push(name); });
  if (!added) return; toast(added + ' master' + (added === 1 ? '' : 's') + ' added from “' + from.join('”, “') + '”' + (missing ? '; ' + missing + ' layers skipped (glyph not in this font)' : '') + '.', 'ok'); render(); changed('font'); }
function addMasterEmpty(p) { const m0 = p.masters[selM] || p.masters[0]; let n = 'New Master', k = 2; while (p.masters.some((x) => x.name === n)) n = 'New Master ' + k++;
  /* Handbuch: neuer, leerer Master – alle Ebenen leer, Metriken auf Standardwerten */
  const m = { name: n, loc: (+m0.loc || 0) + 100, ascender: 800, capHeight: 700, xHeight: 500, descender: -200, italicAngle: 0 }; if (m0.locs) m.locs = m0.locs.map((v, j) => (j === 0 ? m.loc : v));
  p.masters.push(m); const dw = +p.unitsPerEm ? Math.round(+p.unitsPerEm * 0.6) : 600; for (const g of app.font.glyphs) g.layers[n] = { width: g.layers[m0.name] && !g.layers[m0.name].paths.length && !g.layers[m0.name].components.length ? g.layers[m0.name].width : dw, paths: [], components: [], anchors: [] };
  selM = p.masters.length - 1; multi2.m.clear(); toast('Empty master “' + n + '” added.', 'ok'); }
function addMasterCopy(p, i, plain) { const m = clone(p.masters[i]); let n = plain ? 'New Master' : m.name + '#2', k = 2; const base = plain ? n : m.name + '#'; while (p.masters.some((x) => x.name === n)) n = plain ? base + ' ' + k++ : base + ++k; if (!plain) m.label = p.masters[i].label || p.masters[i].name; m.name = n; m.loc = (+m.loc || 0) + 100; if (m.locs) m.locs[0] = m.loc; p.masters.splice(i + 1, 0, m); for (const g of app.font.glyphs) if (g.layers[p.masters[i].name]) g.layers[n] = clone(g.layers[p.masters[i].name]); for (const k2 of p.kerning || []) if (k2.mv && k2.mv[p.masters[i].name] != null) k2.mv[n] = k2.mv[p.masters[i].name]; toast('Master “' + (m.label || n) + '” added.', 'ok'); selM = i + 1; }
function bind() {
  root.querySelector('.shClose').onclick = close;
  root.querySelector('#fiHelp').onclick = async () => { const { dialog } = await import('./main.js'); const h = HELP[page] || []; dialog((PAGES.find((x) => x[0] === page) || [, ''])[1] + ' · Help', '<div class="fiHelpTxt">' + h.map((x) => '<p>' + x + '</p>').join('') + '</div>', [{ label: 'OK', primary: true }]); };
  root.querySelector('.shTabs').onclick = (e) => { const b = e.target.closest('[data-page]'); if (b) { page = b.dataset.page; cpPick = null; render(); } };
  root.ondblclick = (e) => { if (e.target.closest('[data-cp-sel]')) { const add = root.querySelector('.cpDesc [data-cp-pick]'); if (add && !add.disabled) add.click(); } };
  if (!root._stems) root._stems = true, root.addEventListener('click', (e) => { const p = app.font.project; const add = e.target.closest('[data-stem-add]'), del = e.target.closest('[data-stem-del]'), dir = e.target.closest('[data-stem-dir]'); if (!add && !del && !dir) return; e.stopPropagation();
    if (!p.stemDefs || !p.stemDefs.length) { // bisherige zwei Felder in die Liste übernehmen
      p.stemDefs = []; const has = (k) => p[k] != null || p.masters.some((x) => x[k] != null); if (has('stemV')) p.stemDefs.push({ name: 'Vertical', horizontal: false }); if (has('stemH')) p.stemDefs.push({ name: 'Horizontal', horizontal: true });
      for (const m of p.masters) m.stemValues = p.stemDefs.map((x) => +((x.horizontal ? m.stemH ?? p.stemH : m.stemV ?? p.stemV) || 0)); }
    if (add) { const h = add.dataset.stemAdd === 'h'; const n = p.stemDefs.filter((x) => x.horizontal === h).length; p.stemDefs.push({ name: (h ? 'hStem' : 'vStem') + n, horizontal: h }); for (const m of p.masters) { m.stemValues = (m.stemValues || p.stemValues || []).slice(); while (m.stemValues.length < p.stemDefs.length) m.stemValues.push(0); } }
    if (dir) { const k = +dir.dataset.stemDir; const SD = p.stemDefs; const valsOf = (m) => { const vals = m.stemValues || p.stemValues || []; const iH = SD.findIndex((x) => x.horizontal), iV = SD.findIndex((x) => !x.horizontal); return SD.map((x, j) => (j === iH && m.stemH != null ? m.stemH : j === iV && m.stemV != null ? m.stemV : vals[j] ?? 0)); };
      const keep = p.masters.map(valsOf); SD[k].horizontal = !SD[k].horizontal; const iH = SD.findIndex((x) => x.horizontal), iV = SD.findIndex((x) => !x.horizontal);
      p.masters.forEach((m, j) => { m.stemValues = keep[j].map((v) => +v || 0); if (iH >= 0) m.stemH = m.stemValues[iH]; else delete m.stemH; if (iV >= 0) m.stemV = m.stemValues[iV]; else delete m.stemV; }); }
    if (del) { const k = +del.dataset.stemDel; const sd = p.stemDefs[k]; const first = p.stemDefs.findIndex((x) => x.horizontal === sd.horizontal) === k; p.stemDefs.splice(k, 1); for (const m of p.masters) { m.stemValues = (m.stemValues || p.stemValues || []).slice(); m.stemValues.splice(k, 1); if (first) { const nk = p.stemDefs.findIndex((x) => x.horizontal === sd.horizontal); const key = sd.horizontal ? 'stemH' : 'stemV'; if (nk >= 0) m[key] = m.stemValues[nk]; else delete m[key]; } } if (!p.stemDefs.length) delete p.stemDefs; }
    delete p.stemValues; changed('font'); render(); }, true);
  if (!root._numName) root._numName = true, root.addEventListener('change', (e) => { const t = e.target.closest('[data-num-name]'); if (!t) return; const p = app.font.project; const k = +t.dataset.numName; const old = p.numbers[k], nn = t.value.trim().replace(/\s+/g, '');
    if (!nn || nn === old || p.numbers.includes(nn) || !/^[A-Za-z_][\w.]*$/.test(nn)) { t.value = old; if (nn && nn !== old) toast('Use a new name with letters, digits, _ and . only.', 'warn'); return; } p.numbers[k] = nn; for (const m of p.masters) if (m.numberValues && old in m.numberValues) { m.numberValues[nn] = m.numberValues[old]; delete m.numberValues[old]; } changed('font'); }, true);
  if (!root._stemName) root._stemName = true, root.addEventListener('change', (e) => { const t = e.target.closest('[data-stem-name]'); if (!t) return; const sd = (app.font.project.stemDefs || [])[+t.dataset.stemName]; if (sd && t.value.trim()) { sd.name = t.value.trim(); changed('font'); } }, true);
  if (!root._cpFile) root.addEventListener('change', (e) => { if (e.target.dataset && IMPORT_PARAMS.has(e.target.dataset.cp)) refreshPaths(); });
  if (!root._cpFile) root._cpFile = true, root.addEventListener('click', async (e) => { const b = e.target.closest('[data-cp-file]'); if (!b) return; e.stopPropagation(); const inp = b.parentElement.querySelector('[data-cp]'); const n = await pickImportFile(); if (!n || !inp) return; inp.value = n; inp.dispatchEvent(new Event('input', { bubbles: true })); }, true);
  if (!root._palEdit) root._palEdit = true, root.addEventListener('click', (e) => { /* Handbuch: Wert von „Color Palettes“ anklicken öffnet den Paletten-Editor */
    const b = e.target.closest('[data-cp-edit], input[data-cp="Color Palettes"]'); if (!b) return; const inp = b.matches('input') ? b : b.parentElement.querySelector('[data-cp]'); if (!inp || inp.dataset.cp !== 'Color Palettes') return; e.stopPropagation(); e.preventDefault();
    const R = window.__ff && window.__ff.runCmd; if (R) Promise.resolve(R('colorPalettes')).then(() => render()).catch(() => {}); }, true);
  if (!root._genDel) root._genDel = true, root.addEventListener('click', (e) => { const b = e.target.closest('[data-gen-del]'); if (!b) return; e.preventDefault(); e.stopPropagation(); const k = b.dataset.genDel; /* Handbuch: jede General-Zeile hat ein Minus zum Entfernen */
    editFont('Remove ' + k, () => { delete P()[k]; }); fiHooks.gShown.delete(k); render(); }, true);
  if (!root._vmEdit) root._vmEdit = true, root.addEventListener('click', async (e) => { /* Handbuch: Wert von „Virtual Master“ anklicken und die Achsenkoordinaten wie bei einem Master einstellen */
    const b = e.target.closest('[data-cp-edit], input[data-cp="Virtual Master"]'); if (!b) return; const inp = b.matches('input') ? b : b.parentElement.querySelector('[data-cp]'); if (!inp || inp.dataset.cp !== 'Virtual Master') return; e.stopPropagation(); e.preventDefault();
    const p = P(); const ax = p.axes && p.axes.length ? p.axes : [{ name: p.axisName || 'Weight', tag: 'wght' }]; let cur = []; try { cur = JSON.parse(inp.value || '[]'); } catch (er) { cur = []; } if (!Array.isArray(cur)) cur = [];
    const at = (a) => { const x = cur.find((c) => c && (c.Axis === a.name || c.Axis === a.tag)); return x ? x.Location : ''; };
    const { dialog } = await import('./main.js'); const r = await dialog('Virtual Master', '<div class="fiGrid">' + ax.map((a, i) => '<label class="fi"><span>' + esc(a.name || a.tag) + '</span><input id="vmAx' + i + '" data-numfield value="' + esc(at(a)) + '" spellcheck="false"></label>').join('') + '</div><div class="hint">Coordinates of the virtual master on each axis. Set the new axis for the existing masters in Masters.</div>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
    if (r !== 'ok') return; const v = ax.map((a, i) => ({ Axis: a.name || a.tag, Location: +(document.getElementById('vmAx' + i).value || 0) || 0 })); inp.value = JSON.stringify(v); inp.dispatchEvent(new Event('input', { bubbles: true })); }, true);
  if (!root._cpEdit) root._cpEdit = true, root.addEventListener('click', async (e) => { const b = e.target.closest('[data-cp-edit]'); if (!b) return; e.stopPropagation(); const inp = b.parentElement.querySelector('[data-cp]'); if (!inp) return;
    const c0 = cpOf(inp.dataset.cp); if (c0 && c0.t === 'list') { /* Listen-Parameter: Listeneditor mit einer Zeile je Eintrag, + und − (wie Glyphs) */
      const { dialog } = await import('./main.js'); const items = inp.value.split(/\s*,\s*/).filter((x) => x !== ''); const row = (v) => '<div class="cpLRow"><input value="' + esc(v) + '" spellcheck="false"><button class="pbtn" data-lr-del title="Remove this entry">−</button></div>';
      const pr = dialog('Edit ' + inp.dataset.cp, '<div id="cpListEd">' + items.map(row).join('') + '</div><button class="pbtn" data-lr-add title="Add an entry">+</button><div class="hint">' + esc(c0.d) + '</div>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
      const body = document.getElementById('dlgBody'); body.onclick = (ev) => { if (ev.target.closest('[data-lr-del]')) ev.target.closest('.cpLRow').remove(); else if (ev.target.closest('[data-lr-add]')) { const L = document.getElementById('cpListEd'); L.insertAdjacentHTML('beforeend', row('')); L.lastElementChild.querySelector('input').focus(); } };
      const r = await pr; body.onclick = null; if (r !== 'ok') return; const v = [...document.querySelectorAll('#cpListEd input')].map((x) => x.value.trim()).filter(Boolean).join(', '); const n = root.querySelector('[data-cp="' + CSS.escape(inp.dataset.cp) + '"]'); if (n) { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); } return; }
    const { dialog } = await import('./main.js'); const r = await dialog('Edit ' + inp.dataset.cp, '<textarea id="cpLong" rows="10" spellcheck="false">' + esc(inp.value.replace(/,\s*/g, ',\n')) + '</textarea><div class="hint">One value per line (or separated by commas).</div>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
    if (r !== 'ok') return; const v = document.getElementById('cpLong').value.split('\n').map((x) => x.trim()).filter(Boolean).join(', '); const n = root.querySelector('[data-cp="' + CSS.escape(inp.dataset.cp) + '"]'); if (n) { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); } }, true);
  bindListDrag();
  if (!root._cpRowSel) { root._cpRowSel = true; root.addEventListener('mousedown', (e) => { /* Handbuch: Zeilen per Klick, Strg-Klick, Umschalt-Klick wählen */
    const tr = e.target.closest && e.target.closest('.fiTable.cp .fiTr[data-cprow]'); if (!tr || e.target.closest('input, button, select, textarea')) return; e.preventDefault(); const k = +tr.dataset.cprow;
    if (e.ctrlKey || e.metaKey) { if (cpRowSel.has(k)) cpRowSel.delete(k); else cpRowSel.add(k); cpRowAnchor = k; }
    else if (e.shiftKey) { cpRowSel.clear(); for (let i = Math.min(cpRowAnchor, k); i <= Math.max(cpRowAnchor, k); i++) cpRowSel.add(i); }
    else { cpRowSel.clear(); cpRowSel.add(k); cpRowAnchor = k; }
    root.querySelectorAll('.fiTable.cp .fiTr[data-cprow]').forEach((x) => x.classList.toggle('sel', cpRowSel.has(+x.dataset.cprow))); tr.focus(); });
    root.addEventListener('focusin', (e) => { if (cpRowSel.size && e.target.closest && /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName) && !e.target.closest('.fiTable.cp .fiTr[data-cprow]')) { cpRowSel.clear(); root.querySelectorAll('.fiTable.cp .fiTr.sel').forEach((x) => x.classList.remove('sel')); } });
    root.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && e.target.closest && e.target.closest('.fiTable.cp .fiTr[data-cprow]')) { e.preventDefault(); root.querySelectorAll('.fiTable.cp .fiTr[data-cprow]').forEach((x) => { cpRowSel.add(+x.dataset.cprow); x.classList.add('sel'); }); } }); }
  if (!root._listKeys) { root._listKeys = true; root.addEventListener('keydown', (e) => { /* Glyphs: Strg+A wählt alle Einträge der Liste, Entf löscht die gewählten */
    const b = e.target && e.target.closest && e.target.closest('.fiSideList button'); if (!b) return; const kind = b.dataset.selM != null ? 'm' : b.dataset.selI != null ? 'i' : null; if (!kind) return; const p = P();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); const n = kind === 'm' ? p.masters.length : (p.instances || []).length; multi2[kind] = new Set([...Array(n).keys()]); render(); root.querySelector('.fiSideList button.on')?.focus(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); const del = root.querySelector(kind === 'm' ? '[data-del-m]' : '[data-del-i]'); if (del) del.click(); } }); }
  if (!root._verKey) { root._verKey = true; root.addEventListener('keydown', (e) => { const t = e.target; if (!t || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return; const d = e.key === 'ArrowUp' ? 1 : -1; const p = P();
    if (t.dataset.ver === 'min') { e.preventDefault(); e.stopPropagation(); p.version = stepVersion(p.version, d); syncVer(); return; }
    if (t.dataset.ver === 'maj') { e.preventDefault(); e.stopPropagation(); const m = /^\s*(\d+)(?:\.(\d+))?/.exec(String(p.version || '1.000')) || [0, '1', '0']; p.version = Math.max(0, +m[1] + d) + '.' + String(+(m[2] || 0)).padStart(3, '0'); syncVer(); return; }
    if (t.dataset.k === 'date') { e.preventDefault(); e.stopPropagation(); p.date = stepDate(p.date, d); t.value = p.date; } }, true); }
  if (!root._feaCur) { root._feaCur = true; const cur = (e) => { const ta = e.target; if (!ta || ta.id !== 'feaCode' || page !== 'features') return; const c0 = P().features || ''; showNoteBar(P(), viewTag(c0) || featureAtLine(c0, viewLine0(c0) + ta.value.slice(0, ta.selectionStart).split('\n').length)); }; root.addEventListener('click', cur); root.addEventListener('keyup', cur); }
  root.onclick = async (e) => { const t = e.target.closest('button, input, select') || e.target; const p = P(); const D = t.dataset || {};
    if (D.verStep != null) { p.version = stepVersion(p.version, +D.verStep); syncVer(); return; }
    if (D.metAdd != null) { const b = root.querySelector('[data-exm-add]'); if (b) { b.click(); setTimeout(() => root.querySelector('[data-exm-add]')?.scrollIntoView({ block: 'nearest' }), 50); } return; }
    if (D.dateStep != null) { p.date = stepDate(p.date, +D.dateStep); const inp = root.querySelector('[data-k="date"]'); if (inp) inp.value = p.date; return; }
    if (D.axPop != null) { cpPick = cpPick === 'axpop' + D.axPop ? null : 'axpop' + D.axPop; render(); return; }
    if (D.axSet != null) { const a = p.axes[+D.axSet]; a.name = D.name; a.tag = D.tag; if (+D.axSet === 0) p.axisName = D.name; cpPick = null; render(); return; }
    if (D.selM != null) { selM = pickMulti(multi2.m, +D.selM, selM, e); render(); root.querySelector('[data-sel-m="' + selM + '"]')?.focus({ preventScroll: true }); return; } /* Fokus bleibt in der Liste: Strg+A/Entf wirken (K221) */
    if (D.selI != null) { selVF = -1; selI = pickMulti(multi2.i, +D.selI, selI, e); cpPick = null; render(); root.querySelector('[data-sel-i="' + selI + '"]')?.focus({ preventScroll: true }); return; }
    if (D.addAxMenu != null) { cpPick = cpPick === 'axes' ? null : 'axes'; render(); return; }
    if (D.addAx != null) { const tag = D.addAx === 'XXXX' ? 'XXXX' : D.addAx; const def = { wght: 400, wdth: 100, opsz: 12, ital: 0, slnt: 0 }[tag] ?? 0; p.axes.push({ name: D.name === 'Custom' ? 'Custom' : D.name, tag }); for (const m of p.masters) m.locs = (m.locs || [m.loc]).concat([def]); for (const x of p.instances || []) x.locs = (x.locs || [x.loc]).concat([def]); cpPick = null; render(); return; }
    if (D.delAx != null) { const k = +D.delAx; p.axes.splice(k, 1); for (const m of p.masters.concat(p.instances || [])) { const l = m.locs || [m.loc]; l.splice(k, 1); m.locs = l.length > 1 ? l : undefined; m.loc = l[0]; } render(); return; }
    if (D.cpSel != null) { cpSel = D.cpSel; root.querySelectorAll('.cpNames [data-cp-sel]').forEach((x) => x.classList.toggle('on', x.dataset.cpSel === cpSel)); const q0 = root.querySelector('#cpSearch'); cpListRender(q0 ? q0.value : '', true); return; }
    if (D.numAdd != null) { const N = (p.numbers = p.numbers || []); let k = N.length + 1, n = 'number' + k; while (N.includes(n)) n = 'number' + ++k; N.push(n); render(); const el = root.querySelector('[data-num-name="' + (N.length - 1) + '"]'); if (el) { el.focus(); el.select(); } return; }
    if (D.numDel != null) { const n = p.numbers[+D.numDel]; p.numbers.splice(+D.numDel, 1); for (const m of p.masters) if (m.numberValues) delete m.numberValues[n]; if (!p.numbers.length) delete p.numbers; render(); return; }
    if (D.cpAdd != null) { cpPick = cpPick === 'cp' ? null : 'cp'; render(); return; }
    if (D.cpPick != null) { const n = D.cpPick; const c = cpOf(n); const def = c ? (c.t === 'bool' ? 1 : c.t === 'list' ? [] : c.t === 'num' ? 0 : c.t === 'master' ? p.masters[0].name : '') : ''; const o = cpOwner(p); if (cpKnown(c)) c.set(o, c.defv ? c.defv(o, p) : def); else (o.customParams = o.customParams || []).push({ name: n, value: def }); cpPick = null; render(); const inp = [...root.querySelectorAll('[data-cp]')].find((x) => x.dataset.cp === n); if (inp) inp.focus(); return; }
    if (D.cpDel != null) { const c = cpOf(D.cpDel); const o = cpOwner(p); if (D.cpi != null) { o.customParams.splice(+D.cpi, 1); if (!o.customParams.length) delete o.customParams; } else if (cpKnown(c) && c.del) c.del(o); render(); return; }
    if (t.id === 'fiNow') { const d = new Date(); p.date = d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' +0000'); render(); return; }
    if (t.closest && t.closest('#fiScale')) { let nu = +root.querySelector('[data-k="unitsPerEm"]').value; const old = +(before.project.unitsPerEm) || 1000; p.unitsPerEm = old;
      if (!(nu > 0) || nu === old) { const { dialog } = await import('./main.js'); const r = await dialog('Scale Font', '<label class="fi"><span>New Units per Em</span><input id="fiScaleTo" value="' + old + '" inputmode="numeric"></label><div class="hint">Outlines, metrics, kerning and guides are scaled to the new size.</div>', [{ label: 'Cancel' }, { label: 'Scale', primary: true, value: 'ok' }]); if (r !== 'ok') { render(); return; } nu = +document.getElementById('fiScaleTo').value; if (!(nu > 0) || nu === old) { render(); return; } }
      scaleTo(nu); render(); return; }
    if (D.addMMenu != null) { cpPick = cpPick === 'mast' ? null : 'mast'; render(); return; }
    if (D.addMFont != null) { cpPick = null; render(); addOtherFont(); return; }
    if (D.addM != null) { cpPick = null; addMasterEmpty(p); render(); changed('font'); return; }
    if (D.dupM != null) { cpPick = null; const idx = multi2.m.size > 1 ? [...multi2.m].sort((a, b) => b - a) : [+D.dupM]; const names = idx.map((j) => p.masters[j].name); for (const nm of names) addMasterCopy(p, p.masters.findIndex((x) => x.name === nm), false); multi2.m.clear(); render(); return; }
    if (D.delM != null) { const idx = multi2.m.size > 1 ? [...multi2.m].sort((a, b) => b - a) : [+D.delM]; if (idx.length >= p.masters.length) { toast('A font needs at least one master.', 'warn'); return; }
      { const { dialog } = await import('./main.js'); const nms = idx.map((j) => p.masters[j].name); const r = await dialog(nms.length > 1 ? 'Delete Masters' : 'Delete Master', '<p>' + (nms.length > 1 ? 'Delete the masters ' + nms.map((n) => '“' + esc(n) + '”').join(', ') : 'Delete the master “' + esc(nms[0]) + '”') + ' and the layers of all glyphs in ' + (nms.length > 1 ? 'them' : 'it') + '?</p>', [{ label: 'Cancel' }, { label: 'Delete', primary: true, value: 'ok' }]); if (r !== 'ok') return; } /* Rückfrage, weil Löschen im Font-Info-Fenster sonst nur über Rückgängig zurückkommt */
      for (const i of idx) { const nm = p.masters[i].name; p.masters.splice(i, 1); for (const g of app.font.glyphs) delete g.layers[nm]; if (app.master === nm) app.master = p.masters[0].name; }
      fixFirstMaster(p); multi2.m.clear(); selM = Math.max(0, Math.min(...idx) - 1); render(); return; }
    if (D.addIMenu != null) { cpPick = cpPick === 'inst' ? null : 'inst'; render(); return; }
    if (D.addI != null) { (p.instances = p.instances || []).push({ name: 'Regular', loc: p.masters[0].loc, locs: p.masters[0].locs ? p.masters[0].locs.slice() : undefined, weightClass: 400 }); selI = p.instances.length - 1; cpPick = null; render(); return; }
    if (D.instMaster != null) { cpPick = null; instanceAsMaster(p, +D.instMaster); render(); return; }
    if (D.addVf != null) { (p.vfSettings = p.vfSettings || []).push({ name: 'Regular', active: true, customParams: [] }); selVF = p.vfSettings.length - 1; cpPick = null; render(); return; }
    if (D.wcPop != null) { cpPick = cpPick === 'wc' ? null : 'wc'; render(); return; }
    if (D.wcSet != null) { p.instances[selI].weightClass = +D.wcSet; cpPick = null; render(); return; }
    if (D.selVf != null) { selVF = +D.selVf; cpPick = null; render(); return; }
    if (D.delVf != null) { p.vfSettings.splice(+D.delVf, 1); if (!p.vfSettings.length) delete p.vfSettings; selVF = p.vfSettings && p.vfSettings.length ? Math.min(+D.delVf, p.vfSettings.length - 1) : -1; render(); return; }
    if (D.addIEach != null) { p.instances = p.instances || []; for (const m of p.masters) { const wc = (WEIGHTS.find((w) => m.name.replace(/\s/g, '').toLowerCase().includes(w[1].toLowerCase())) || [400])[0]; p.instances.push({ name: m.label || m.name, loc: m.loc, locs: m.locs ? m.locs.slice() : undefined, weightClass: wc }); } selI = p.instances.length - 1; cpPick = null; toast(p.masters.length + ' instances added.', 'ok'); render(); return; }
    if (D.dupI != null) { const x = clone(p.instances[+D.dupI]); x.name += ' Copy'; p.instances.splice(+D.dupI + 1, 0, x); selI = +D.dupI + 1; render(); return; }
    if (D.delI != null) { const idx = multi2.i.size > 1 ? [...multi2.i].sort((a, b) => b - a) : [+D.delI]; for (const i of idx) p.instances.splice(i, 1); multi2.i.clear(); selI = Math.max(0, Math.min(...idx) - 1); render(); return; }
    if (page === 'features') { const r = featuresClick(t, p); if (r === 'keep') return; if (r) { const ln = D.feaAuto; render(); return; } }
    if (D.feaLine != null) { fea.sel = null; setView(p.features || '', +D.feaLine); render(); const ta = root.querySelector('#feaCode'); if (ta) { ta.setSelectionRange(0, 0); ta.scrollTop = 0; } const b = [...root.querySelectorAll('[data-fea-line]')].find((x) => +x.dataset.feaLine === +D.feaLine); if (b) b.focus({ preventScroll: true }); return; } /* Fokus bleibt in der Liste: Entf löscht den Eintrag, nicht ein Zeichen (FE3-088) */
    if (D.feaAdd != null) { const ta = root.querySelector('#feaCode'); const add = D.feaAdd === 'class' ? '\n@NewClass = [ ];\n' : '\nfeature xxxx {\n    \n} xxxx;\n'; p.features = (p.features || '').replace(/\s*$/, '') + '\n' + add; render(); gotoLine((p.features.split('\n').length) - (D.feaAdd === 'class' ? 1 : 3)); return; }
    if (t.id === 'feaUpdate') { /* Handbuch: Update legt die automatischen Features als Einträge an (Code „# Automatic Code“ wird beim Export erzeugt) */
      if (p.autoFeatures !== false) { const { autoInfo: ai, userFeatures: uf } = await import('./featurespage.js'); const have = new Set(uf(p.features || '').map((f) => f.tag)); const add = (ai(p).tags || []).filter((tg) => !have.has(tg));
        const blk = (tg) => 'feature ' + tg + ' {\n    # Automatic Code\n} ' + tg + ';'; let c0 = p.features || '';
        /* aalt steht wie in Glyphs immer vor allen anderen Features */
        if (add.includes('aalt')) { const m = /^\s*feature\s+\w{4}\s*\{/m.exec(c0); const k = m ? m.index + (m[0].length - m[0].trimStart().length) : -1; c0 = k >= 0 ? c0.slice(0, k) + blk('aalt') + '\n\n' + c0.slice(k) : c0.replace(/\s*$/, '') + '\n\n' + blk('aalt') + '\n'; }
        const rest = add.filter((tg) => tg !== 'aalt');
        if (add.length) p.features = ((rest.length ? c0.replace(/\s*$/, '') + '\n\n' + rest.map(blk).join('\n\n') + '\n' : c0)).replace(/^\n+/, ''); }
      /* Handbuch: Update legt auch den Präfix „Languagesystems“ und die automatischen Klassen an bzw. frischt sie auf */
      { const FP = await import('./featurespage.js'); let c = p.features || ''; const ls = FP.autoLangsys(FP.autoInfo(p)).join('\n');
        const lre = /^# Prefix: Languagesystems\n(?:languagesystem [^\n]*\n?)*/m;
        if (lre.test(c)) c = c.replace(lre, '# Prefix: Languagesystems\n' + ls + '\n'); else if (!/^\s*languagesystem\b/m.test(c)) c = '# Prefix: Languagesystems\n' + ls + '\n\n' + c.replace(/^\n+/, '');
        for (const k of FP.autoClassNames()) { const re = new RegExp('^(\\s*@' + k + '\\s*=\\s*\\[)[^\\]]*(\\])', 'm'); if (re.test(c)) c = c.replace(re, (m0, x, y) => x + ' ' + FP.autoClass(k).join(' ') + ' ' + y); }
        p.features = c; }
      render(); return; }
    if (t.id === 'feaCheck') checkFea();
  };
  /* Handbuch: Master-Eigenschaften für mehrere gewählte Master auf einmal ändern */
  root.oninput = (e) => { const t = e.target; if (t.dataset && t.dataset.m != null && t.dataset.f !== 'name' && multi2.m.size > 1 && multi2.m.has(+t.dataset.m)) { for (const j of multi2.m) inputOne({ type: e.type, target: { dataset: { ...t.dataset, m: String(j) }, value: t.value, checked: t.checked, tagName: t.tagName, type: t.type, id: t.id, closest: (q) => t.closest(q), classList: t.classList } }); t.classList.remove('fiMulti'); t.placeholder = ''; return; } inputOne(e); };
  /* Handbuch: Zahlenfelder nehmen nur Zahlen (UPM 16–16384); Ungültiges wird markiert und beim Verlassen zurückgesetzt */
  /* Handbuch: Familien- und Stilnamen am besten nur A–Z, a–z, 0–9 und Leerzeichen – Hinweis, aber kein Verbot */
  if (!root._asciiCheck) { root._asciiCheck = true; root.addEventListener('change', (e) => { const t = e.target; if (!t || t.tagName !== 'INPUT') return; if (t.dataset.ver === 'min' && +t.value.replace(/\D/g, '') > 999) { const p = P(); const mj = /^\s*(\d+)/.exec(String(p.version || '1'))?.[1] || '1'; p.version = (+mj) + '.999'; t.value = '999'; toast('The minor version goes from 000 to 999 (e.g. 1.005).', 'warn'); return; } /* head.fontRevision: drei Nachkommastellen */
    if (t.dataset.m != null && t.dataset.f === 'name' && !t.value.trim()) { const m = P().masters[+t.dataset.m]; toast('A master needs a name. The previous name is kept.', 'warn'); if (m) t.value = m.label || m.name; return; } if (t.dataset.ax != null && t.dataset.f === 'tag' && t.value.length !== 4) { const a = (P().axes || [])[+t.dataset.ax]; toast('An axis tag has exactly four characters, e.g. wght or WDTH.', 'warn'); t.value = (a && a.tag) || ''; return; } const fam = t.dataset.k === 'familyName', sty = t.dataset.inst != null && t.dataset.f === 'name'; if (!fam && !sty) return;
    if (/[^A-Za-z0-9 ]/.test(t.value)) toast((fam ? 'Family names' : 'Style names') + ' work best with only A–Z, a–z, 0–9 and spaces. Other characters can cause problems in some apps.', 'warn', 4000); }); }
  if (!root._numCheck) { root._numCheck = true; const isNumF = (t) => t && t.tagName === 'INPUT' && t.type !== 'checkbox' && ((t.dataset.k && NUMK.has(t.dataset.k)) || (t.dataset.m != null && METF.has(t.dataset.f)));
    const bad = (t) => { const v = t.value.trim().replace(',', '.'); if (t.dataset.f === 'italicAngle' && v === '') return false; if (v === '' || isNaN(+v)) return true; if (t.dataset.k === 'unitsPerEm' && (+v < 16 || +v > 16384)) return true; if (t.dataset.k === 'gridSpacing' && +v < 0) return true; return false; };
    root.addEventListener('input', (e) => { const t = e.target; if (!isNumF(t)) return; const b = bad(t); t.classList.toggle('bad', b); t.title = b ? (t.dataset.k === 'unitsPerEm' ? 'Enter a number from 16 to 16384' : 'Enter a number') : ''; if (b) e.stopImmediatePropagation(); }, true);
    root.addEventListener('change', (e) => { const t = e.target; if (!isNumF(t) || !bad(t)) return; e.stopImmediatePropagation(); const p = P(); const cur = t.dataset.k ? p[t.dataset.k] : (() => { const m = p.masters[+t.dataset.m]; return m && m[t.dataset.f] !== undefined ? m[t.dataset.f] : p[t.dataset.f]; })(); t.value = cur == null ? '' : String(cur); t.classList.remove('bad'); t.title = ''; toast(t.dataset.k === 'unitsPerEm' ? 'Units per Em must be a number from 16 to 16384.' : 'Please enter a number.', 'warn'); }, true); }
  const inputOne = (e) => { const t = e.target; const p = P();
    if (t.id === 'cpSearch') { cpListRender(t.value); return; }
    if (t.id === 'instPrevTxt') { instTxt = t.value; drawInstPreview(); return; }
    if (page === 'instances') setTimeout(drawInstPreview, 0);
    if (t.dataset.ver) { const mj = root.querySelector('[data-ver="maj"]').value.replace(/\D/g, '') || '0', mn = root.querySelector('[data-ver="min"]').value.replace(/\D/g, '') || '0'; p.version = (+mj) + '.' + String(+mn).padStart(3, '0'); return; }
    if (page === 'features' && featuresInput(t, p)) return;
    if (t.dataset.k) { const k = t.dataset.k; let v = t.type === 'checkbox' ? t.checked : t.value;
      if (k === 'fileFormat') { p.fileFormat = +v; render(); return; }
      if (k === 'autoAlignOff') { if (v) p.autoAlign = false; else delete p.autoAlign; return; }
      if (NUMK.has(k) && v !== '') v = +v; if (k === 'note' || k === 'date') { if (v === '') delete p[k]; else p[k] = v; return; }
      if (t.id === 'feaCode') { viewSet(p, v); syncNums(); refreshSide(root, p); return; }
      p[k] = v; }
    if (t.dataset.cp != null) { const n = t.dataset.cp; const c = cpOf(n); const v = t.dataset.cpbool != null ? (t.checked ? 1 : 0) : cpParse(n, t.value); if (t.dataset.cpi != null) cpOwner(p).customParams[+t.dataset.cpi].value = v; else if (cpKnown(c)) c.set(cpOwner(p), v); }
    if (t.dataset.cpon != null) { const o = cpOwner(p); const x = o.customParams[+t.dataset.cpon]; const c = cpOf(x.name);
      if (t.checked && cpKnown(c) && c.get(o) === undefined) { c.set(o, x.value); o.customParams.splice(+t.dataset.cpon, 1); if (!o.customParams.length) delete o.customParams; render(); return; } /* eingebauter Parameter wieder aktiv */
      if (t.checked) delete x.disabled; else x.disabled = true; t.closest('.fiTr').classList.toggle('off', !t.checked); }
    if (t.dataset.cponk != null && !t.checked) { const n = t.dataset.cponk; const c = cpOf(n); if (c && c.get && c.del) { const v = c.get(p); c.del(p); (p.customParams = p.customParams || []).push({ name: n, value: JSON.parse(JSON.stringify(v ?? '')), disabled: true }); render(); return; } }
    if (t.dataset.numVal != null) { const m = p.masters[selM]; const n = p.numbers[+t.dataset.numVal]; m.numberValues = m.numberValues || {}; if (t.value === '') delete m.numberValues[n]; else m.numberValues[n] = +t.value || 0; return; }
    if (t.dataset.ax != null) { const a = p.axes[+t.dataset.ax]; if (t.dataset.f === 'hidden') { if (t.checked) a.hidden = true; else delete a.hidden; } else if (t.dataset.f === 'tag' && t.value.length !== 4) { /* wie Glyphs: nur vierstellige Tags; Meldung beim Verlassen (change unten) */ } else { a[t.dataset.f] = t.value; if (t.dataset.f === 'name' && +t.dataset.ax === 0) p.axisName = t.value; } }
    if (t.dataset.m != null) { const m = p.masters[+t.dataset.m], f = t.dataset.f;
      if (f === 'name') { const old = m.name, nn = t.value.trim(); if (!nn) return; /* leer: Meldung beim Verlassen (change-Prüfung) */ /* gleicher Name wie ein anderer Master: nur der angezeigte Name ändert sich (Glyphs erlaubt doppelte Namen) */ if (nn === old || p.masters.some((x) => x !== m && x.name === nn)) { if (nn === old) delete m.label; else m.label = nn; const b = root.querySelector('[data-sel-m="' + t.dataset.m + '"] b'); if (b) b.textContent = nn; changed('font'); return; } delete m.label; for (const g of app.font.glyphs) if (g.layers[old]) { g.layers[nn] = g.layers[old]; delete g.layers[old]; } for (const k of p.kerning || []) if (k.mv && k.mv[old] != null) { k.mv[nn] = k.mv[old]; delete k.mv[old]; } if (app.master === old) app.master = nn; m.name = nn; const b = root.querySelector('[data-sel-m="' + t.dataset.m + '"] b'); if (b) b.textContent = nn; }
      else if (/^ext\d$/.test(f)) { setExt(m, p.axes[+f.slice(3)].name, t.value); recomputeAxisMappings(p); }
      else if (/^loc\d$/.test(f)) { const k = +f.slice(3); const l = m.locs || [m.loc]; l[k] = +t.value; m.locs = l.length > 1 ? l : undefined; m.loc = l[0]; }
      else if (f.startsWith('stem:')) { const k = +f.slice(5); const SD = p.stemDefs || []; const v = (m.stemValues || p.stemValues || []).slice(); while (v.length < SD.length) v.push(0); v[k] = +t.value || 0; m.stemValues = v;
        if (SD[k] && SD.findIndex((x) => x.horizontal === SD[k].horizontal) === k) { if (t.value === '') delete m[SD[k].horizontal ? 'stemH' : 'stemV']; else m[SD[k].horizontal ? 'stemH' : 'stemV'] = +t.value; } }
      else if (f.startsWith('z_')) { m.zones = Object.assign(zonesOf(p, m.name), m.zones || {}); m.zones[f.slice(2)] = +t.value || 0; if (m.zones.xHeight) m.overshoot = Math.abs(m.zones.xHeight); }
      else { if (t.value === '') delete m[f]; else if (!isNaN(+t.value)) m[f] = +t.value; } }
    if (t.dataset.vf != null) { const v = p.vfSettings[+t.dataset.vf], f = t.dataset.f; if (f === 'active') v.active = t.checked; else if (f === 'name') v.name = t.value; else if (f === 'params') v.customParams = (v.customParams || []).filter((c) => c.value && typeof c.value === 'object' && !Array.isArray(c.value)).concat(t.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i2 = l.indexOf('='); const n = (i2 < 0 ? l : l.slice(0, i2)).trim(); const val = i2 < 0 ? '' : l.slice(i2 + 1).trim(); return { name: n, value: /^-?\d+(\.\d+)?$/.test(val) ? +val : val }; })); return; }
    if (t.dataset.inst != null) { const x = p.instances[+t.dataset.inst], f = t.dataset.f;
      if (f === 'exports') { if (t.checked) delete x.exports; else x.exports = false; }
      else if (f === 'isBold' || f === 'isItalic') { if (t.checked) x[f] = true; else delete x[f]; }
      else if (['name', 'linkStyle', 'familyName', 'postscriptFontName', 'removeGlyphs', 'renameGlyphs', 'statEntry', 'statElidable'].includes(f)) { if (t.value === '' && f !== 'name') delete x[f]; else x[f] = t.value; if (f === 'name') { const b = root.querySelector('[data-sel-i="' + t.dataset.inst + '"] b'); if (b) b.textContent = t.value; } }
      else if (/^ext\d$/.test(f)) { setExt(x, p.axes[+f.slice(3)].name, t.value); recomputeAxisMappings(p); }
      else if (/^loc\d$/.test(f)) { const k = +f.slice(3); const l = x.locs || [x.loc]; l[k] = +t.value; x.locs = l.length > 1 ? l : undefined; x.loc = l[0]; }
      else x[f] = +t.value;
      if (f === 'weightClass' && t.tagName === 'INPUT') { x[f] = Math.max(1, Math.min(1000, Math.round(+t.value || 400))); }
      if (e.type === 'change' && (t.type === 'checkbox' || t.tagName === 'SELECT' || (f === 'weightClass' && t.tagName === 'INPUT'))) render(); }
  };
  root.onchange = (e) => { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || (e.target.dataset && e.target.dataset.f === 'weightClass')) root.oninput(e); };
  const ta = root.querySelector('#feaCode'); if (ta) { ta.addEventListener('scroll', () => { root.querySelector('#feaNums').scrollTop = ta.scrollTop; }); ta.addEventListener('keydown', (e) => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('    ', s, ta.selectionEnd, 'end'); viewSet(P(), ta.value); } }); }
}
function gotoLine(ln) { const code = P().features || ''; let off = viewLine0(code); const n = viewText(code).split('\n').length;
  if (feaView.z >= 0 && (ln <= off || ln > off + n)) { setView(code, null); render(); off = 0; } /* Zeile liegt außerhalb des gezeigten Eintrags: ganzen Code zeigen */
  const ta = root.querySelector('#feaCode'); if (!ta) return; ln -= off; const lines = ta.value.split('\n'); let pos = 0; for (let i = 0; i < ln - 1; i++) pos += lines[i].length + 1; ta.focus(); ta.setSelectionRange(pos, pos + (lines[ln - 1] || '').length); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18; ta.scrollTop = Math.max(0, (ln - 5) * lh); }
function syncNums() { const ta = root.querySelector('#feaCode'); if (ta && ta.__paint) ta.__paint(); const n = (ta.value.match(/\n/g) || []).length + 1; const o = viewLine0(P().features || ''); root.querySelector('#feaNums').textContent = Array.from({ length: n }, (_, i) => i + 1 + o).join('\n'); }
export function checkFea() {
  const p = P(); const errors = []; const warnings = [];
  const names = app.font.glyphs.map((g) => g.name);
  /* Handbuch: Tokens ($zahl, ${a:width}, $[Filter]) werden vor dem Kompilieren eingesetzt – wie beim Export */
  let tokCtx = null; const tok = (c) => { if (c.indexOf('$') < 0) return c; try { tokCtx = tokCtx || tokenContext(); return GW.expandTokens(c, tokCtx); } catch (e) { errors.push({ line: null, msg: 'Token: ' + e.message }); return c; } };
  for (const code0 of feaVariants(p.features || '')) { const code = tok(code0); const e0 = [], w0 = []; try { compileFeatures(code, { glyphNames: names, normalize: GW.normalizeName, warnings: w0, errors: e0 }); } catch (e) { e0.push({ line: null, msg: e.message }); } for (const e of e0) if (!errors.some((x) => x.line === e.line && x.msg === e.msg)) errors.push(e); for (const w of w0) if (!warnings.includes(w)) warnings.push(w); }
  // Häufigster Fehler zuerst klar benennen: Regel ohne Semikolon
  const lines = (p.features || '').split('\n');
  lines.forEach((l, i) => { const t = l.replace(/#.*/, '').trim(); if (/^(sub|substitute|pos|position|ignore|rsub|enum)\b/.test(t) && !/;\s*$/.test(t)) errors.unshift({ line: i + 1, msg: 'Missing semicolon “;” at the end of the rule' }); });
  for (let i = errors.length - 1; i >= 0; i--) if (/gibt es nicht|does not exist/.test(errors[i].msg) && /[„“][{}\[\];][“”]/.test(errors[i].msg)) errors.splice(i, 1); /* Scheinfehler „}“ */
  for (let i = errors.length - 1; i >= 0; i--) { const m = /(?:Glyphe „(.+)“ gibt es nicht|Glyph “(.+)” does not exist)/.exec(errors[i].msg); if (m) m[1] = m[1] || m[2]; /* Scheinfehler: Feature-/Lookup-Name nach feature, lookup oder } */ if (m && errors[i].line && new RegExp('(feature|lookup|\\})\\s+' + m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(lines[errors[i].line - 1] || '')) errors.splice(i, 1); }
  errors.sort((a, b) => (a.line || 1e9) - (b.line || 1e9));
  { const ta = root.querySelector('#feaCode'); const o = viewLine0(p.features || ''); if (ta && ta.__setErrors) ta.__setErrors(errors.map((e) => e.line - o).filter((l) => l > 0)); }
  fea.errs = new Map(errors.filter((e) => e.line).map((e) => [e.line, e.msg])); markSide(root, p.features || ''); window.__ffFeaGoto = gotoLine;
  const out = root.querySelector('#feaOut'), ul = root.querySelector('#feaErr'); if (!out || !ul) return errors;
  if (!errors.length && !warnings.length) { out.textContent = 'No errors.'; out.style.color = 'var(--ok)'; ul.innerHTML = ''; return errors; }
  out.textContent = errors.length + ' error(s)' + (warnings.length > errors.length ? ', more notes below' : ''); out.style.color = 'var(--err)';
  const items = errors.map((e) => ({ ...e, kind: 'err' })).concat(warnings.filter((w) => !errors.some((e) => w.includes(e.msg))).map((w) => ({ line: null, msg: w.replace(/^Feature[- ]?[Cc]ode:?\s*/, ''), kind: 'warn' })));
  ul.innerHTML = items.map((e) => '<li class="' + e.kind + '"' + (e.line ? ' data-line="' + e.line + '"' : '') + '>' + (e.line ? '<b>Line ' + e.line + '</b> ' : '') + esc(e.msg) + (e.line ? ' <span class="go">go to line →</span>' : '') + (e.line && fixFor(e.msg) ? ' <button class="pbtn feaFix" data-fix-line="' + e.line + '" data-fix-msg="' + esc(e.msg) + '" title="' + esc(fixFor(e.msg).label) + '"><svg viewBox="0 0 12 12" width="11" height="11"><path d="M8.5 1.5a2.5 2.5 0 0 0-2.4 3.2L1.8 9a.9.9 0 0 0 1.2 1.2l4.3-4.3A2.5 2.5 0 0 0 10.5 3.5L9 5 7 3z" fill="currentColor"/></svg> ' + esc(fixFor(e.msg).label) + '</button>' : '') + '</li>').join('');
  ul.onclick = (ev) => { const fb = ev.target.closest('[data-fix-line]'); if (fb) { const fx = fixFor(fb.dataset.fixMsg); if (fx) { const ta0 = root.querySelector('#feaCode'); p.features = applyFix(p.features || '', +fb.dataset.fixLine, fx); if (ta0) { ta0.value = viewText(p.features); syncNums(); } checkFea(); } return; } const li = ev.target.closest('[data-line]'); if (!li) return; gotoLine(+li.dataset.line); };
  return errors;
}
