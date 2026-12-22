// Ductus – Bilder wie in Glyphs nur verlinken (Handbuch: „not copied into the Glyphs file, but merely referenced“).
// In der Windows-App: Bild über den Windows-Dateidialog wählen → Pfad (relativ zur .glyphs-Datei, sonst absolut) in
// imagePath, keine Bilddaten in der Datei; beim Öffnen werden verlinkte Bilder von der Platte geladen (nur im Speicher).
// Im Web (keine Dateipfade) bettet Ductus die Bilder weiter ein.
import { app, onChange, changed } from './app.js';

const inv = () => (typeof window !== 'undefined' && window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) || null;
export const canLink = () => !!inv();
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', psd: 'image/vnd.adobe.photoshop', pdf: 'application/pdf', svg: 'image/svg+xml', heic: 'image/heic' };
const extOf = (p) => (String(p).match(/\.([a-z0-9]+)$/i) || [])[1] || '';
const baseOf = (p) => String(p).split(/[\\/]/).pop();
const isAbs = (p) => /^([a-z]:)?[\\/]/i.test(p);
const docDir = () => { const d = app.docPath && app.docPathName === app.fileName ? app.docPath : null; return d ? d.replace(/[^\\/]+$/, '') : null; };
// Pfad für die Datei: neben/unter der .glyphs-Datei relativ, sonst absolut
export function storedPath(abs) { const d = docDir(); if (d && abs.toLowerCase().startsWith(d.toLowerCase())) return abs.slice(d.length).replace(/\\/g, '/'); return abs; }
export function absPath(p) { if (!p) return null; if (isAbs(p)) return p; const d = docDir(); return d ? d + p.replace(/\//g, '\\') : null; }
// Windows-Dialog: File-Objekte mit __path (absoluter Pfad); null = kein Windows (Aufrufer nimmt den Browser-Dialog)
export async function pickLinkedFiles(multi) {
  const I = inv(); if (!I) return null; let ps = [];
  try { ps = await I('pick_image_files', { multi: !!multi }); } catch (e) { return null; }
  const out = []; for (const p of ps) { try { const b = await I('read_image_file', { path: p }); const f = new File([new Uint8Array(b)], baseOf(p), { type: MIME[extOf(p).toLowerCase()] || '' }); f.__path = p; out.push(f); } catch (e) { /* unlesbar */ } }
  return out;
}
// Bilddaten eines verlinkten Bildes laden (Daten-URL; PDF/TIFF/PSD über imgdecode.js)
const loading = new Map();
export function loadLinked(im) {
  const I = inv(); const p = absPath(im && im.path); if (!I || !p || im.data) return Promise.resolve(false);
  if (!loading.has(p)) loading.set(p, (async () => {
    const b = await I('read_image_file', { path: p }); const f = new File([new Uint8Array(b)], baseOf(p), { type: MIME[extOf(p).toLowerCase()] || '' });
    const { imageData } = await import('./editextras.js'); const r = await imageData(f); return r && r.data; })().catch(() => null));
  return loading.get(p).then((d) => { if (!d) return false; im.data = d; im.linked = true; return true; });
}
function allImages(font) { const out = []; for (const g of font.glyphs) for (const L of Object.values(g.layers)) { if (!L) continue; for (const x of [L, L.background, ...(L.assoc || [])]) if (x && x.image) out.push(x.image); } return out; }
// nach dem Öffnen: alle verlinkten Bilder der Schrift laden (für Anzeige und sbix-/SVG-Export)
let lastFont = null;
export function initImageLinks() {
  if (!inv()) return;
  onChange(() => { const f = app.font; if (!f || f === lastFont) return; lastFont = f;
    const ims = allImages(f).filter((im) => !im.data && im.path); if (!ims.length) return;
    Promise.all(ims.map(loadLinked)).then((r) => { if (r.some(Boolean)) changed('view'); }); });
}
if (typeof window !== 'undefined') window.__ffImageLinks = { storedPath, absPath, canLink };
