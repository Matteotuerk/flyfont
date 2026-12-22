// Handbuch (Source Formats): Eine geöffnete UFO-Quelle wird mit Strg+S wieder als UFO gespeichert,
// in ihrem Format (UFO 2 bleibt UFO 2, UFO 3 bleibt UFO 3). Speichern unter… wählt wie gewohnt ein anderes Format.
import { app, toast, changed } from './app.js';
import { fontHooks, download } from './io.js';
import { buildUFOFiles, zipStore } from './ufoexport.js';

// files: Map Pfad → File; label: Name des gewählten Ordners; dir: dessen Handle (falls vorhanden)
export async function rememberUFO(files, label, dir) {
  const keys = [...files.keys()].map((k) => k.replace(/\\/g, '/'));
  const meta = keys.find((k) => /metainfo\.plist$/i.test(k)); if (!meta) return null;
  let fmt = 3; try { const v = files.get(meta) || files.get(meta.replace(/\//g, '\\')); const t = v && (typeof v === 'string' ? v : await v.text()); const m = t && t.match(/<key>formatVersion<\/key>\s*<integer>(\d+)<\/integer>/); if (m) fmt = +m[1]; } catch (e) { /* */ }
  const single = /\.ufo$/i.test(label || '') || !keys.some((k) => /\.designspace$/i.test(k));
  app.ufoSource = { dir: dir || null, fmt: fmt === 2 ? 2 : 3, single, name: String(label || 'Font.ufo') };
  return app.ufoSource;
}

async function writeDir(dir, files) {
  if (dir.queryPermission && (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted') { if (!dir.requestPermission || (await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('No permission to write into “' + dir.name + '”'); }
  const keepByDir = new Map();
  for (const f of files) {
    const parts = f.name.split('/'); let h = dir;
    for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p, { create: true });
    const fh = await h.getFileHandle(parts[parts.length - 1], { create: true }); const w = await fh.createWritable(); await w.write(f.data); await w.close();
    const d = parts.slice(0, -1).join('/'); if (/\.glif$/i.test(f.name)) { if (!keepByDir.has(d)) keepByDir.set(d, new Set()); keepByDir.get(d).add(parts[parts.length - 1]); }
  }
  /* gelöschte Glyphen: alte .glif-Dateien aus den geschriebenen Glyphen-Ordnern entfernen */
  for (const [d, keep] of keepByDir) { try { let h = dir; for (const p of d.split('/').filter(Boolean)) h = await h.getDirectoryHandle(p); const old = []; for await (const [n] of h.entries()) if (/\.glif$/i.test(n) && !keep.has(n)) old.push(n); for (const n of old) await h.removeEntry(n); } catch (e) { /* */ } }
}

// Dateien, die zurück in die Quelle gehen (bei einer einzelnen .ufo ohne den Ordnernamen davor)
export function ufoSaveFiles(font, src) {
  let files = buildUFOFiles(font, { formatVersion: src.fmt });
  if (src.single) { const first = files[0] && files[0].name.split('/')[0]; files = files.filter((f) => f.name.startsWith(first + '/')).map((f) => ({ name: f.name.slice(first.length + 1), data: f.data })); }
  return files;
}

export async function saveUFO() {
  const src = app.ufoSource; let files;
  try { files = ufoSaveFiles(app.font, src); } catch (e) { console.error(e); toast('Could not save: ' + e.message, 'err'); return false; }
  try {
    if (src.dir) await writeDir(src.dir, files);
    else download(src.name.replace(/\.(ufo|designspace)$/i, '') + (src.single ? '.ufoz' : '.zip'), zipStore(src.single ? files.map((f) => ({ name: src.name + '/' + f.name, data: f.data })) : files));
  } catch (e) { console.error(e); toast('Could not save: ' + e.message, 'err'); return false; }
  app.savedRev = app.font.rev; changed('saved'); toast('Saved: ' + src.name + ' (UFO ' + src.fmt + ')' + (src.dir ? '' : ' – as ZIP in Downloads'), 'ok');
  return true;
}

export function initUFOSave() {
  fontHooks.before.push(() => { app.ufoSource = null; });
  const prev = app.saveHook;
  app.saveHook = (as) => (!as && app.ufoSource ? saveUFO() : prev ? prev(as) : undefined);
}
