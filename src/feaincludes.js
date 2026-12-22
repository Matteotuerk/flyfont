// Ductus – include(datei.fea) im Feature-Code: Dateien neben der Schrift.
// Quellen: geöffneter UFO-/Paket-Ordner bzw. .ufoz (alle .fea darin), Windows-App (liest neben der Schriftdatei nach),
// und .fea-Dateien, die mit File › Import › Features geholt wurden.
import { app, toast } from './app.js';
import { setIncludeProvider } from '../engine/otlayout.js';
import { tauri } from './winapp.js';

const norm = (p) => String(p).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/\.\//g, '/').trim();
const store = () => { if (!app.font) return null; if (!app.font.feaIncludes) app.font.feaIncludes = new Map(); return app.font.feaIncludes; };

export function lookupInclude(path) {
  const m = app.font && app.font.feaIncludes; if (!m || !m.size) return null; const want = norm(path);
  if (m.has(want)) return m.get(want);
  const tail = want.replace(/^(\.\.\/)+/, ''); /* „../features/x.fea“ → Pfadende vergleichen */
  for (const [k, v] of m) if (k === tail || k.endsWith('/' + tail)) return v;
  const base = tail.split('/').pop(); for (const [k, v] of m) if (k.split('/').pop() === base) return v;
  return null;
}

// Ordner/ZIP-Inhalt (Map Pfad → File) merken
export async function rememberIncludes(files) {
  const m = store(); if (!m) return 0; let n = 0;
  for (const [p, f] of files) { if (!/\.fea$/i.test(p)) continue; try { m.set(norm(p), typeof f === 'string' ? f : await f.text()); n++; } catch (e) { /* */ } }
  return n;
}
export function addInclude(name, text) { const m = store(); if (m) m.set(norm(name), String(text)); }

// Windows-App: fehlende include-Dateien neben der Schriftdatei lesen (vor Export / Prüfung)
const includePaths = (code) => { const out = []; String(code || '').replace(/(^|[;{}\s])include\s*\(\s*([^)]+?)\s*\)/g, (m, a, p) => { out.push(p); return m; }); return out; };
export async function preloadIncludes() {
  const inv = tauri(); if (!inv || !app.font) return; const dp = app.docPath && app.docPathName === app.fileName ? app.docPath : null; if (!dp) return;
  const dir = dp.replace(/[^\\/]+$/, ''); const seen = new Set(); let todo = includePaths(app.font.project.features);
  for (let guard = 0; todo.length && guard < 200; guard++) {
    const p = todo.shift(); if (seen.has(p) || lookupInclude(p) != null) continue; seen.add(p);
    const full = /^([a-z]:)?[\\/]/i.test(p) ? p : dir + p;
    try { const t = await inv('read_text_file', { path: full }); addInclude(p, t); todo = todo.concat(includePaths(t)); } catch (e) { /* bleibt „nicht gefunden“ – Meldung beim Kompilieren */ }
  }
}

export function initFeaIncludes() {
  setIncludeProvider(lookupInclude);
  window.addEventListener('ff-fontloaded', () => setTimeout(() => preloadIncludes().catch(() => {}), 50));
  window.__ffInc = { lookupInclude, rememberIncludes, addInclude, preloadIncludes };
}
