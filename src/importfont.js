// Ductus – Custom Parameters „Import Font“ (Schrift) und „Import Master“ (Master) wie Glyphs:
// beim Export Glyphen bzw. einen Master aus einer anderen .glyphs-Datei einmischen.
// Die gewählte Datei wird gemerkt (Browser: IndexedDB; Windows-App: zusätzlich ein voller Pfad lesbar).
import { app, toast } from './app.js';
import { Font } from './model.js';
import * as GW from '../engine/fontbuilder.js';
import { readLayers, readBackgrounds } from './glyphsio.js';

const DB = 'ductus-imports', ST = 'files';
const cache = new Map(); /* Dateiname oder Pfad → Text */
const parsed = new Map(); /* Text → { project, raws } */
function idb() { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbAll() { const db = await idb(); return new Promise((res, rej) => { const out = []; const c = db.transaction(ST, 'readonly').objectStore(ST).openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return res(out); out.push([cur.key, cur.value]); cur.continue(); }; c.onerror = () => rej(c.error); }); }
async function idbPut(k, v) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction(ST, 'readwrite'); tx.objectStore(ST).put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); }
const tauri = () => (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) || null;
export const IMPORT_PARAMS = new Set(['Import Font', 'Import Master']);
const keyOf = (v) => String(v || '').trim();
const baseOf = (v) => keyOf(v).split(/[\\/]/).pop();

/* beim Start: gemerkte Dateien laden; in der Windows-App außerdem Pfade aus der offenen Schrift lesen */
export async function loadImports() { try { for (const [k, v] of await idbAll()) cache.set(k, v); } catch (e) { /* kein IndexedDB */ } await refreshPaths(); }
export async function refreshPaths() {
  const inv = tauri(); if (!inv || !app.font) return; const p = app.font.project; const vals = [];
  for (const c of p.customParams || []) if (c && c.name === 'Import Font') vals.push(c.value);
  for (const m of p.masters || []) for (const c of m.customParams || (p.masterParams || {})[m.name] || []) if (c && c.name === 'Import Master') vals.push(c.value);
  for (const v of vals) { const k = keyOf(v); if (!/[\\/]/.test(k) || cache.has(k)) continue; try { const t = await inv('read_text_file', { path: k }); cache.set(k, t); } catch (e) { /* Pfad fehlt */ } }
}
export function rememberImport(name, text) { cache.set(name, text); idbPut(name, text).catch(() => {}); }
export const importText = (v) => cache.get(keyOf(v)) ?? cache.get(baseOf(v)) ?? null;
/* Datei wählen und merken; liefert den Namen für den Parameter */
export function pickImportFile() {
  return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.glyphs'; i.onchange = async () => { const f = i.files[0]; if (!f) return res(null); const t = await f.text(); rememberImport(f.name, t); toast('“' + f.name + '” is remembered for export.', 'ok'); res(f.name); }; i.click(); });
}
function engineOf(text) {
  if (parsed.has(text)) return parsed.get(text);
  const d = GW.parsePlist(text); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); const r = f.toEngine(); parsed.set(text, r); return r;
}
/* Ebenen-/Metrik-Schlüssel eines Masters der anderen Datei auf einen eigenen Master umschreiben */
const pickMaster = (other, name, idx) => { const ms = other.masters.map((m) => m.name); return ms.includes(name) ? name : ms[idx] !== undefined ? ms[idx] : ms[0]; };
/* in project/raws (aus toEngine) einmischen; ändert beide; Warnungen in warnings */
export function mergeImports(project, raws, warnings) {
  const names = new Set(raws.map((r) => r.name)); const own = project.masters.map((m) => m.name);
  for (const c of project.customParams || []) {
    if (!c || c.name !== 'Import Font' || c.disabled) continue; const t = importText(c.value);
    if (t == null) { warnings.push('Import Font: “' + keyOf(c.value) + '” is not available – choose the file again in Font Info › Custom Parameters.'); continue; }
    let o; try { o = engineOf(t); } catch (e) { warnings.push('Import Font: ' + e.message); continue; } let n = 0; const added = new Set();
    for (const r of o.raws) { if (names.has(r.name)) continue; const s = JSON.parse(JSON.stringify(o.project.glyphSettings[r.name] || {})); const nr = { name: r.name, layers: {} }; const mm = {}; const comps = s.components ? {} : null;
      own.forEach((m, i) => { const k = pickMaster(o.project, m, i); if (r.layers[k]) nr.layers[m] = JSON.parse(JSON.stringify(r.layers[k])); if (s.masterMetrics && s.masterMetrics[k]) mm[m] = s.masterMetrics[k]; if (comps && s.components[k]) comps[m] = s.components[k]; });
      s.masterMetrics = mm; if (comps) s.components = comps; project.glyphSettings[r.name] = s; raws.push(nr); names.add(r.name); added.add(r.name); (project.glyphOrder || []).push(r.name); n++; }
    /* Kerning der eingemischten Glyphen mitnehmen */
    for (const k of o.project.kerning || []) { if (!(added.has(k.left) || added.has(k.right)) || (project.kerning || []).some((x) => x.left === k.left && x.right === k.right)) continue; const mv = {}; own.forEach((m, i) => { const km = pickMaster(o.project, m, i); if (k.mv && k.mv[km] != null) mv[m] = k.mv[km]; }); (project.kerning = project.kerning || []).push({ left: k.left, right: k.right, value: mv[own[0]] ?? k.value, mv }); }
    if (!n) warnings.push('Import Font: “' + baseOf(c.value) + '” has no glyphs that this font does not have already.');
  }
  project.masters.forEach((m, i) => {
    const list = m.customParams || (project.masterParams || {})[m.name] || []; const c = list.find((x) => x && x.name === 'Import Master' && !x.disabled); if (!c) return;
    const t = importText(c.value); if (t == null) { warnings.push('Import Master (' + m.name + '): “' + keyOf(c.value) + '” is not available – choose the file again.'); return; }
    let o; try { o = engineOf(t); } catch (e) { warnings.push('Import Master: ' + e.message); return; }
    const k = pickMaster(o.project, m.name, 0); const byName = new Map(o.raws.map((r) => [r.name, r])); let n = 0;
    for (const r of raws) { const src = byName.get(r.name); if (!src || !src.layers[k]) continue; r.layers[m.name] = JSON.parse(JSON.stringify(src.layers[k])); const s = project.glyphSettings[r.name] = project.glyphSettings[r.name] || {}; const os = o.project.glyphSettings[r.name] || {};
      s.masterMetrics = Object.assign({}, s.masterMetrics, { [m.name]: (os.masterMetrics || {})[k] || {} }); if (os.components && os.components[k]) { s.components = Object.assign({}, s.components, { [m.name]: os.components[k] }); } else if (s.components) delete s.components[m.name]; n++; }
    for (const key of ['ascender', 'descender', 'xHeight', 'capHeight', 'italicAngle']) { const om = o.project.masters.find((x) => x.name === k); if (om && om[key] != null) m[key] = om[key]; }
    if (!n) warnings.push('Import Master (' + m.name + '): no glyph names in common with “' + baseOf(c.value) + '”.');
  });
}
if (typeof window !== 'undefined') window.__ffImports = { rememberImport, importText, mergeImports };
