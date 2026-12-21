// Ductus – WOFF2 klein machen: Brotli (brotli-wasm, Apache-2.0) wird erst beim ersten WOFF2-Export geladen.
// Ohne Netz bleibt die Datei gültig, nur unkomprimiert. settings.brotliBase kann auf einen eigenen Ordner zeigen.
import { makeWOFF2 } from '../engine/woff2.js';
import { app } from './app.js';
const VER = '3.0.1';
let api = null;
const imp = (u) => import(/* @vite-ignore */ u);
async function brotli() {
  if (api) return api;
  const base = ((app.settings && app.settings.brotliBase) || 'https://cdn.jsdelivr.net/npm/brotli-wasm@' + VER + '/').replace(/\/?$/, '/');
  const m = await imp(base + 'index.web.js'); api = await m.default; return api;
}
export async function compressWoff2Files(res) {
  const fs = ((res && res.files) || []).filter((f) => f.woff2 && f.sfnt); if (!fs.length) return res;
  try { const b = await brotli(); for (const f of fs) f.data = makeWOFF2(f.sfnt, (raw) => b.compress(raw, { quality: 11 })); }
  catch (e) { (res.warnings = res.warnings || []).push('WOFF2 saved without compression: Brotli could not be loaded (' + e.message + ').'); }
  for (const f of fs) delete f.sfnt;
  return res;
}
if (typeof window !== 'undefined') window.__ffWoff2 = compressWoff2Files;
