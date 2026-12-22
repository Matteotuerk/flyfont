// Ductus – File › New Project: .glyphsproject = eigene Instanzen zu einer verknüpften .glyphs-Datei (wie Glyphs).
// Die Quelldatei muss nicht offen sein; Export baut die Schrift aus der Quelle mit den Instanzen des Projekts.
import { app, toast } from './app.js';
import { Font } from './model.js';
import * as GW from '../engine/fontbuilder.js';
import { readLayers, readBackgrounds } from './glyphsio.js';
import { rememberImport, importText, refreshPaths } from './importfont.js';
import { runExport, chooseDir, exportDir } from './exportdlg.js';
import { download } from './io.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WIN = () => !!(window.__TAURI__ && window.__TAURI__.core);
let P = null; /* offenes Projekt: { name, fontFile, exportPath, instances (Glyphs-Instanz-Dicts), sel, handle, dir } */

export const isProjectName = (n) => /\.glyphsproject$/i.test(n || '');
const srcText = () => (P && P.fontFile ? importText(P.fontFile) : null);
function srcInstances() { const t = srcText(); if (!t) return null; try { const d = GW.parsePlist(t); return (d.instances || []).map((x) => JSON.parse(JSON.stringify(x))); } catch (e) { return null; } }

export function projectText(p = P) {
  const doc = { '.appVersion': '3343', '.formatVersion': 3, fontFile: p.fontFile || '', instances: p.instances };
  if (p.exportPath) doc.exportPath = p.exportPath;
  return GW.stringifyPlist(doc);
}
export function parseProject(text, name) {
  const d = GW.parsePlist(text); return { name: name || 'Untitled.glyphsproject', fontFile: d.fontFile || d.font || '', exportPath: d.exportPath || d.exportFolder || '', instances: Array.isArray(d.instances) ? d.instances : [], sel: [0] };
}

export function newProject() { P = { name: 'Untitled.glyphsproject', fontFile: '', exportPath: '', instances: [], sel: [] }; show(); }
export function openProjectText(text, name, handle) { P = parseProject(text, name); P.handle = handle || null; refreshPaths().then(() => { if (P && P.fontFile && !srcText()) toast('The linked font “' + P.fontFile + '” is not available. Click the path to link it again.', 'warn', 7000); render(); }); show(); }

/* Font-Objekt aus Quelle + Projekt-Instanzen */
export function projectFont(p = P) {
  const t = p && p.fontFile ? importText(p.fontFile) : null; if (!t) throw new Error('No valid font source.');
  const d = GW.parsePlist(t); d.instances = JSON.parse(JSON.stringify(p.instances));
  const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); return f;
}
export async function exportProject(p = P, opts = {}) {
  const f = projectFont(p); const saved = app.font, savedM = app.master;
  const o = Object.assign({ tab: 'otf', flavor: 'cff', woff: false, woff2: false, removeOverlap: true, autohint: true, check: false }, app.settings.exportOpts || {}, { tab: 'otf', check: false }, opts);
  app.font = f; app.master = f.masters[0];
  try { const chosen = (f.project.instances || []).filter((x) => x.exports !== false); if (!chosen.length) { toast('No active instances in the project.', 'warn'); return null; } return await runExport(o, chosen, p.dir || null); }
  finally { app.font = saved; app.master = savedM; }
}

async function saveProject(as) {
  const text = projectText(); let name = P.name;
  if (WIN() && P.exportPath === undefined) { /* */ }
  if (!as && P.handle && P.handle.createWritable) { const w = await P.handle.createWritable(); await w.write(text); await w.close(); toast('Saved “' + name + '”.', 'ok'); return; }
  if ('showSaveFilePicker' in window) { try { const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Glyphs Project', accept: { 'application/octet-stream': ['.glyphsproject'] } }] }); const w = await h.createWritable(); await w.write(text); await w.close(); P.handle = h; P.name = h.name; render(); toast('Saved “' + h.name + '”.', 'ok'); return; } catch (e) { if (e.name === 'AbortError') return; } }
  download(name, new TextEncoder().encode(text)); toast('“' + name + '” downloaded.', 'ok');
}

function pickSource() {
  return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.glyphs'; i.onchange = async () => { const f = i.files[0]; if (!f) return res(null); const t = await f.text(); rememberImport(f.name, t); res(f.name); }; i.click(); });
}

/* ---------- Fenster ---------- */
const FIELDS = [['name', 'Style Name', 'text'], ['weightClass', 'Weight Class', 'num'], ['widthClass', 'Width Class', 'num'], ['axesValues', 'Axis Coordinates', 'list'], ['linkStyle', 'Style Linking: Instance', 'text']];
function cpText(it) { return (it.customParameters || []).map((c) => c.name + ' = ' + (typeof c.value === 'object' ? JSON.stringify(c.value) : c.value)).join('\n'); }
function parseCp(t) { return t.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf('='); const name = (i < 0 ? l : l.slice(0, i)).trim(); let v = i < 0 ? '' : l.slice(i + 1).trim(); try { if (/^[[{"\d-]/.test(v)) v = JSON.parse(v); } catch (e) { /* Text */ } return { name, value: v }; }); }

function show() {
  let w = document.getElementById('projWin');
  if (!w) {
    w = document.createElement('div'); w.id = 'projWin'; w.className = 'projWin'; w.tabIndex = -1; document.body.appendChild(w); w.addEventListener('mousedown', (e) => { if (!e.target.closest('input,textarea,select')) setTimeout(() => w.focus({ preventScroll: true }), 0); });
    w.addEventListener('click', onClick); w.addEventListener('input', onInput); w.addEventListener('change', onInput); w.addEventListener('keydown', onKey, true);
    let drag = null;
    w.addEventListener('dragstart', (e) => { const r = e.target.closest('[data-pi]'); if (!r) return; drag = +r.dataset.pi; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', String(drag)); });
    w.addEventListener('dragover', (e) => { if (drag != null && e.target.closest('[data-pi]')) e.preventDefault(); });
    w.addEventListener('drop', (e) => { const r = e.target.closest('[data-pi]'); if (!r || drag == null) return; e.preventDefault(); const to = +r.dataset.pi; const L = P.instances;
      if (e.altKey) { L.splice(to, 0, JSON.parse(JSON.stringify(L[drag]))); P.sel = [to]; } else { const [x] = L.splice(drag, 1); L.splice(to, 0, x); P.sel = [to]; } drag = null; render(); });
    w.addEventListener('dragend', () => { drag = null; });
  }
  w.hidden = false; render(); w.focus({ preventScroll: true });
}
export function closeProject() { const w = document.getElementById('projWin'); if (w) w.hidden = true; }

function render() {
  const w = document.getElementById('projWin'); if (!w || !P) return; const ok = !!srcText(); const it = P.instances[P.sel[0]];
  w.innerHTML = '<div class="pjHead"><b>' + esc(P.name) + '</b><button class="pjX" data-pj="close" title="Close">×</button></div>' +
    '<div class="pjSrc"><span class="pjLbl">Font Source</span><a href="#" data-pj="src" class="pjPath' + (P.fontFile && !ok ? ' bad' : '') + '" title="' + (P.fontFile && !ok ? 'The linked file is not available. Click to link it again.' : 'Click to link another .glyphs file') + '">' + esc(P.fontFile || 'none') + '</a><button class="pbtn" data-pj="src">Choose…</button></div>' +
    '<div class="pjBody"><div class="pjSide"><div class="pjList">' + P.instances.map((x, i) => '<div class="pjRow' + (P.sel.includes(i) ? ' on' : '') + (x.exports === 0 ? ' off' : '') + (x.type === 'variable' ? ' var' : '') + '" data-pi="' + i + '" draggable="true">' + esc(x.type === 'variable' ? (x.name || 'Variable Font Setting') : x.name || 'Regular') + '</div>').join('') + (P.instances.length ? '' : '<div class="hint">No instances yet. Use + or the arrow to take them from the font.</div>') + '</div>' +
    '<div class="pjBtns"><button class="pbtn" data-pj="add" title="Add instance or variable font setting">+</button><button class="pbtn" data-pj="del" title="Remove selected instances"' + (P.sel.length ? '' : ' disabled') + '>−</button><button class="pbtn" data-pj="restore" title="Restore the instances from the font file"' + (ok ? '' : ' disabled') + '>⟲</button></div></div>' +
    '<div class="pjMain">' + (it ? '<label class="chk"><input type="checkbox" data-pf="exports"' + (it.exports === 0 ? '' : ' checked') + '> Active</label>' + FIELDS.map(([k, l, t]) => '<label class="fl">' + l + '<input data-pf="' + k + '" data-t="' + t + '" value="' + esc(t === 'list' ? (it[k] || []).join(', ') : it[k] ?? '') + '" spellcheck="false"></label>').join('') +
      '<label class="chk"><input type="checkbox" data-pf="isBold"' + (it.isBold ? ' checked' : '') + '> Bold</label><label class="chk"><input type="checkbox" data-pf="isItalic"' + (it.isItalic ? ' checked' : '') + '> Italic</label>' +
      '<label class="fl">Custom Parameters<textarea data-pf="cp" rows="5" spellcheck="false" placeholder="Export Folder = Web&#10;Remove Glyphs = [&quot;a.alt&quot;]">' + esc(cpText(it)) + '</textarea></label><div class="hint">One parameter per line: Name = value. “Export Folder” puts this instance into a subfolder.</div>' : '<p class="hint">Select an instance on the left.</p>') + '</div></div>' +
    '<div class="pjFoot"><span class="pjLbl">Export Destination</span><a href="#" data-pj="dest" class="pjPath">' + esc(P.dir ? P.dir.name : P.exportPath || 'Downloads') + '</a><span class="pjSp"></span><button class="pbtn" data-pj="save">Save</button><button class="pbtn primary" data-pj="export"' + (ok ? '' : ' disabled') + '>Export</button></div>';
}
async function onClick(e) {
  const r = e.target.closest('[data-pi]'); if (r) { const i = +r.dataset.pi; if (e.ctrlKey || e.metaKey) P.sel = P.sel.includes(i) ? P.sel.filter((x) => x !== i) : [...P.sel, i]; else if (e.shiftKey && P.sel.length) { const a = P.sel[0]; P.sel = []; for (let k = Math.min(a, i); k <= Math.max(a, i); k++) P.sel.push(k); } else P.sel = [i]; render(); return; }
  const b = e.target.closest('[data-pj]'); if (!b) return; e.preventDefault(); const k = b.dataset.pj;
  if (k === 'close') closeProject();
  else if (k === 'src') { const n = await pickSource(); if (n) { P.fontFile = n; if (!P.instances.length) P.instances = srcInstances() || []; P.sel = P.instances.length ? [0] : []; render(); } }
  else if (k === 'add') { const m = await import('./main.js'); const v = await m.dialog('Add', '<p>Add a static instance or a variable font setting.</p>', [{ label: 'Cancel' }, { label: 'Variable Font Setting', value: 'var' }, { label: 'Instance', primary: true, value: 'inst' }]); if (!v || v === 'Cancel') return; P.instances.push(v === 'var' ? { name: 'Variable', type: 'variable' } : { name: 'Regular', weightClass: 400, axesValues: [] }); P.sel = [P.instances.length - 1]; render(); }
  else if (k === 'del') { const s = new Set(P.sel); P.instances = P.instances.filter((_, i) => !s.has(i)); P.sel = P.instances.length ? [0] : []; render(); }
  else if (k === 'restore') { const L = srcInstances(); if (L) { P.instances = L; P.sel = L.length ? [0] : []; render(); toast('Instances restored from the font file.', 'ok'); } }
  else if (k === 'dest') { const h = await chooseDir(); if (h) { P.dir = h; P.exportPath = h.name; render(); } }
  else if (k === 'save') saveProject(false);
  else if (k === 'export') { if (!P.dir) P.dir = (P.exportPath && (await exportDir())) || null; try { await exportProject(); } catch (err) { toast('Export failed: ' + err.message, 'err'); } }
}
function onInput(e) {
  const t = e.target; const k = t.dataset.pf; if (!k) return; const it = P.instances[P.sel[0]]; if (!it) return;
  if (k === 'exports') { if (t.checked) delete it.exports; else it.exports = 0; }
  else if (k === 'isBold' || k === 'isItalic') { if (t.checked) it[k] = 1; else delete it[k]; }
  else if (k === 'cp') { const L = parseCp(t.value); if (L.length) it.customParameters = L; else delete it.customParameters; }
  else if (t.dataset.t === 'list') it[k] = t.value.split(/[,\s]+/).filter(Boolean).map(Number);
  else if (t.dataset.t === 'num') { if (t.value === '') delete it[k]; else it[k] = +t.value; }
  else { if (t.value) it[k] = t.value; else delete it[k]; }
  if (e.type === 'change' || k === 'name') { const row = document.querySelector('#projWin [data-pi="' + P.sel[0] + '"]'); if (row) { row.textContent = it.name || 'Regular'; row.classList.toggle('off', it.exports === 0); } }
}
function onKey(e) {
  const inField = /INPUT|TEXTAREA/.test(e.target.tagName); const c = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
  if (c && k === 's') { e.preventDefault(); e.stopPropagation(); saveProject(e.shiftKey); return; }
  if (e.key === 'Escape') { e.stopPropagation(); closeProject(); return; }
  if (inField) { e.stopPropagation(); return; }
  if (c && k === 'c' && P.sel.length) { e.preventDefault(); e.stopPropagation(); projClip = P.sel.map((i) => JSON.parse(JSON.stringify(P.instances[i]))); }
  else if (c && k === 'v' && projClip) { e.preventDefault(); e.stopPropagation(); const at = (P.sel.length ? Math.max(...P.sel) : P.instances.length - 1) + 1; P.instances.splice(at, 0, ...JSON.parse(JSON.stringify(projClip))); P.sel = projClip.map((_, i) => at + i); render(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && P.sel.length) { e.preventDefault(); e.stopPropagation(); const s = new Set(P.sel); P.instances = P.instances.filter((_, i) => !s.has(i)); P.sel = []; render(); }
}
let projClip = null;
if (typeof window !== 'undefined') window.__ffProject = { newProject, openProjectText, projectText, parseProject, projectFont, exportProject, get current() { return P; } };
