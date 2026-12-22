// Ductus – Python für Skripte und Erweiterungen: Pyodide wird erst beim ersten Gebrauch geladen (Makro-Panel,
// Skript, Filter-Erweiterung). Skripte sehen die Schrift über das Modul GlyphsApp; Glyphen werden erst beim Zugriff
// geholt (window.__ductusPy). Alle Änderungen eines Laufs werden danach in EINEM Rückgängig-Schritt übernommen.
import { app, changed, editFont, toast, saveSettings, activeGlyphName, curTab } from './app.js';
import { PY_GLYPHSAPP, PY_PLUGINS } from './pyapi.js';
import { zonesOf } from './glyphsio.js';
import * as GW from '../engine/fontbuilder.js';
import { correctDirection, addExtremesPath } from '../engine/pathops.js';
import { evalMetric, keyFor } from './metrics.js';
import { applyMetricValue } from './editview.js';

export const PYODIDE_VERSION = '314.0.8';
export const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v' + PYODIDE_VERSION + '/full/';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let PY = null, out = null, status = 'off'; const listeners = new Set();
export const pyStatus = () => status;
export const onPyStatus = (f) => listeners.add(f);
const setStatus = (s) => { status = s; listeners.forEach((f) => f(s)); };

function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); });
}
// Ort der Python-Laufzeit: eigene Einstellung, sonst Ordner „pyodide/“ neben Ductus (Windows-App), sonst Internet (CDN)
async function pyBase() {
  if (app.settings.pyodideBase) return app.settings.pyodideBase.replace(/\/?$/, '/');
  if (location.protocol !== 'file:') { try { const r = await fetch('pyodide/pyodide.js', { method: 'HEAD' }); if (r.ok) return new URL('pyodide/', location.href).href; } catch (e) { /* kein lokaler Ordner */ } }
  return PYODIDE_CDN;
}
export function loadPython() {
  if (PY) return PY;
  setStatus('loading');
  PY = (async () => {
    const base = await pyBase();
    if (!window.loadPyodide) await loadScript(base + 'pyodide.js');
    const py = await window.loadPyodide({ indexURL: base });
    py.setStdout({ batched: (t) => { if (app.settings.scriptConsole) console.log(t); else if (out) out.push(t); } }); py.setStderr({ batched: (t) => { if (app.settings.scriptConsole) console.error(t); else if (out) out.push(t); } }); /* Settings › Addons: Use system console */
    py.FS.mkdirTree('/home/pyodide/ductus/GlyphsApp');
    py.FS.writeFile('/home/pyodide/ductus/GlyphsApp/__init__.py', PY_GLYPHSAPP);
    py.FS.writeFile('/home/pyodide/ductus/GlyphsApp/plugins.py', PY_PLUGINS);
    py.runPython("import sys\nif '/home/pyodide/ductus' not in sys.path: sys.path.insert(0, '/home/pyodide/ductus')\nimport GlyphsApp, GlyphsApp.plugins");
    setStatus('ready'); return py;
  })();
  PY.catch(() => { PY = null; setStatus('error'); });
  return PY;
}
export const pythonVersion = async () => (await loadPython()).runPython('import sys; sys.version.split()[0]');

// ---- Brücke: Python fragt Glyphen, Umrisse und Hilfsrechnungen bei Ductus an ----
const cleanLayer = (L) => { const o = {}; for (const k in L) if (k !== 'assoc') o[k] = L[k]; return o; };
window.__ductusPy = {
  glyph: (name) => { const g = app.font.glyph(name); if (!g) return '{}'; const layers = {}; for (const k in g.layers) layers[k] = cleanLayer(g.layers[k]); return JSON.stringify({ layers }); },
  bounds: (name, master) => { const b = app.font.bounds(name, master || app.master); return JSON.stringify(b ? [b.xMin, b.yMin, b.xMax, b.yMax] : null); },
  addExtremes: (json, force) => { const c = JSON.parse(json); const P = addExtremesPath({ closed: c.closed !== false, pts: c.pts.map((q) => ({ a: q.a, l: q.l || q.a, r: q.r || q.a, smooth: !!q.smooth })) }, !!force); return JSON.stringify({ closed: P.closed, pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, smooth: !!q.smooth })) }); },
  flatPaths: (name, master) => JSON.stringify(app.font.flatPaths(name, master || app.master) || []),
  glyphInfo: (name) => JSON.stringify(GW.glyphInfo(name) || {}),
  removeOverlap: (json) => { const cs = JSON.parse(json); const res = GW.removeOverlap(cs.map((P) => ({ pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r })) }))); return JSON.stringify(res.map((c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a, l: q.l || q.a, r: q.r || q.a, smooth: false })) }))); },
  correctDirection: (json) => JSON.stringify(correctDirection(JSON.parse(json)).paths),
};

// Momentaufnahme: Schrift-Daten und Glyphenliste (ohne Umrisse; die kommen beim Zugriff)
const hex = (u) => (u == null ? null : u.toString(16).toUpperCase().padStart(4, '0'));
function snapshot() {
  const p = app.font.project; const t = curTab(); const ver = String(p.version || '1.000').split('.');
  const sel = t && t.type === 'edit' ? [activeGlyphName()].filter(Boolean) : [...app.fontSel];
  const tabText = t && t.type === 'edit' ? (t.text || []).map((n) => { const g = app.font.glyph(n); return g && g.unicode != null ? String.fromCodePoint(g.unicode) : '/' + n + ' '; }).join('') : null;
  return {
    font: { familyName: p.familyName, designer: p.designer, designerURL: p.designerURL, manufacturer: p.manufacturer, manufacturerURL: p.manufacturerURL, copyright: p.copyright, license: p.license, versionMajor: +ver[0] || 1, versionMinor: +(ver[1] || 0), unitsPerEm: +p.unitsPerEm || 1000, note: p.note, customParams: p.customParams || [], fileName: app.fileName },
    masters: p.masters.map((m) => ({ ascender: +p.ascender, descender: +p.descender, capHeight: +p.capHeight, xHeight: +p.xHeight, italicAngle: +p.italicAngle || 0, ...m, zones: zonesOf(p, m.name) })),
    instances: p.instances || [], axes: p.axes || [], kerning: p.kerning || [], features: p.features || '', selection: sel, master: app.master, tabText,
    glyphs: app.font.glyphs.map((g) => { const info = GW.glyphInfo(g.name) || {}; const s = g.settings || {};
      return { name: g.name, unicode: hex(g.unicode), category: s.category || info.category || null, subCategory: s.subCategory || info.subCategory || null, case: s.case || info.case || null, script: s.script || info.script || null,
        leftKerningGroup: g.leftGroup || null, rightKerningGroup: g.rightGroup || null, leftMetricsKey: (g.keys || {}).lsb || null, rightMetricsKey: (g.keys || {}).rsb || null, widthMetricsKey: (g.keys || {}).width || null,
        color: (g.extra || {}).color || null, export: g.export !== false, note: (g.extra || {}).note || null, productionName: s.production || null, tags: (g.extra || {}).tags || [], selected: sel.includes(g.name) }; }),
  };
}
// Text wie in Glyphs-Tabs: Zeichen oder /name
export function namesFromText(text) {
  const out = []; const s = String(text || ''); let i = 0;
  while (i < s.length) { if (s[i] === '/') { let j = i + 1; while (j < s.length && !/[\s/]/.test(s[j])) j++; const n = s.slice(i + 1, j); if (n) out.push(n); i = j; if (s[i] === ' ') i++; continue; }
    const ch = String.fromCodePoint(s.codePointAt(i)); i += ch.length; if (ch === '\n') { out.push('\n'); continue; } out.push(app.font.glyphForChar(ch)); }
  return out;
}
// Änderungen aus Python übernehmen
const SETMAP = { leftKerningGroup: 'leftGroup', rightKerningGroup: 'rightGroup' };
function setField(g, k, v) {
  if (k === 'unicode') { g.unicode = v ? parseInt(v, 16) : null; if (g.unicode == null) delete g.unicode; return; }
  if (SETMAP[k]) { if (v) g[SETMAP[k]] = v; else delete g[SETMAP[k]]; return; }
  if (k === 'leftMetricsKey' || k === 'rightMetricsKey' || k === 'widthMetricsKey') { const kk = k === 'leftMetricsKey' ? 'lsb' : k === 'rightMetricsKey' ? 'rsb' : 'width'; g.keys = { ...(g.keys || {}) }; if (v) g.keys[kk] = v; else delete g.keys[kk]; if (!Object.keys(g.keys).length) delete g.keys; return; }
  if (k === 'export') { if (v === false) g.export = false; else delete g.export; return; }
  if (k === 'color' || k === 'note' || k === 'tags') { g.extra = { ...(g.extra || {}) }; if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) g.extra[k] = v; else delete g.extra[k]; if (!Object.keys(g.extra).length) delete g.extra; return; }
  if (k === 'category' || k === 'subCategory' || k === 'case' || k === 'script' || k === 'productionName') { const kk = k === 'productionName' ? 'production' : k; g.settings = { ...(g.settings || {}) }; if (v) g.settings[kk] = v; else delete g.settings[kk]; if (!Object.keys(g.settings).length) delete g.settings; }
}
function putLayer(g, key, d) {
  const old = g.layers[key] || {}; const L = { ...old, width: d.width, paths: d.paths || [], anchors: d.anchors || [], components: d.components || [] };
  for (const k in d) if (!['master', 'name', 'keys', 'width', 'paths', 'anchors', 'components'].includes(k)) L[k] = d[k];
  if (d.keys && Object.keys(d.keys).length) L.keys = d.keys; else delete L.keys;
  g.layers[key] = L;
}
export function applyChanges(ch, label = 'Run Script') {
  const nGl = Object.keys(ch.glyphs || {}).length + (ch.newGlyphs || []).length; const touched = nGl || Object.keys(ch.font || {}).length || ch.kerning || Object.keys(ch.masters || {}).length;
  if (touched) editFont(label, (f) => {
    const p = f.project;
    for (const k in ch.font || {}) { if (k === 'versionMajor' || k === 'versionMinor') { const v = String(p.version || '1.000').split('.'); const maj = k === 'versionMajor' ? ch.font[k] : +v[0] || 1, mi = k === 'versionMinor' ? ch.font[k] : +(v[1] || 0); p.version = maj + '.' + String(mi).padStart(3, '0'); } else p[k] = ch.font[k]; }
    for (const id in ch.masters || {}) { const m = p.masters.find((x) => x.name === id); if (m) Object.assign(m, ch.masters[id]); }
    if (ch.kerning) p.kerning = ch.kerning;
    const renames = [];
    for (const name in ch.glyphs || {}) { const c = ch.glyphs[name]; const g = f.glyph(name); if (!g) continue;
      for (const k in c.set || {}) setField(g, k, c.set[k]);
      for (const key in c.layers || {}) putLayer(g, key, c.layers[key]);
      for (const nm of c.duplicate || []) { if (f.glyph(nm)) continue; const d = JSON.parse(JSON.stringify(g)); d.name = nm; delete d.unicode; f.glyphs.splice(f.glyphs.indexOf(g) + 1, 0, d); f.reindex(); }
      for (const m of c.sync || []) for (const k of ['width', 'lsb', 'rsb']) { const kk = keyFor(f, name, m, k); if (!kk) continue; const r = evalMetric(f, name, m, k, kk.key); if (r && !isNaN(r.value)) applyMetricValue(f, name, m, k, r.value); } /* layer.syncMetrics() */
      if (c.rename && c.rename !== name && !f.glyph(c.rename)) renames.push([name, c.rename]);
      if (c.delete) f.removeGlyph(name); }
    for (const [a, b] of renames) { const g = f.glyph(a); if (!g) continue; g.name = b; for (const x of f.glyphs) for (const k in x.layers) for (const cp of x.layers[k].components || []) if (cp.ref === a) cp.ref = b; for (const e of p.kerning || []) { if (e.left === a) e.left = b; if (e.right === a) e.right = b; } f.reindex(); }
    for (const nd of ch.newGlyphs || []) { if (f.glyph(nd.name)) continue; const g = f.addGlyph(nd.name); const info = GW.glyphInfo(nd.name) || {}; if (info.unicode != null && g.unicode == null && !f.glyphs.some((x) => x.unicode === info.unicode)) g.unicode = info.unicode;
      for (const k in nd.set || {}) if (k !== 'selected' && k !== 'export' || nd.set[k] === false) setField(g, k, nd.set[k]);
      for (const key in nd.layers || {}) putLayer(g, key, nd.layers[key]); }
  });
  for (const m of ch.messages || []) { if (m.clear) { out && (out.length = 0); continue; } if (m.toast) toast(m.title + ': ' + m.text, 'info', 4000); else import('./main.js').then(({ dialog }) => dialog(esc(m.title || 'Ductus'), '<p style="white-space:pre-wrap">' + esc(m.text) + '</p>', [{ label: 'OK', primary: true }])); }
  for (const t of ch.tabs || []) import('./main.js').then(({ openEdit }) => { const ns = namesFromText(t.text).filter((n) => n !== '\n'); if (ns.length) openEdit(ns, !t.reuse); });
  if (touched) changed('font');
  return { glyphs: nGl };
}
// Python-Fehler ohne die inneren Zeilen der Laufzeit (nur ab dem eigenen Skript)
function trimTrace(msg) { const L = msg.split('\n'); const i = L.findIndex((l) => /^\s*File "(?!\/lib\/python)/.test(l)); return i > 0 ? [L[0]].concat(L.slice(i)).join('\n') : msg; }
// Python-Code ausführen; liefert { output, error, changes }
export async function runPython(code, opts = {}) {
  const py = await loadPython(); out = [];
  const glb = py.globals.get('dict')();
  let error = null, res = null;
  try {
    py.globals.get('GlyphsApp')._load(JSON.stringify(snapshot()));
    py.runPython('from GlyphsApp import *\nfrom GlyphsApp.plugins import *\nimport GlyphsApp as _GA\nfont = Glyphs.font', { globals: glb });
    if (opts.before) opts.before(py, glb);
    await py.runPythonAsync(code, { globals: glb, filename: opts.filename || '<macro>' });
    if (opts.after) await opts.after(py, glb);
    res = applyChanges(JSON.parse(py.globals.get('GlyphsApp')._collect()), opts.label || 'Run Script');
  } catch (e) { error = trimTrace(String(e.message || e).replace(/^PythonError:\s*/, '')); }
  finally { glb.destroy && glb.destroy(); }
  const output = out.join('\n'); out = null;
  return { output, error, changes: res };
}
export function pythonSettingsSaved() { saveSettings(); }
