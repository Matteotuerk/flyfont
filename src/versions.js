// Ductus – Settings › User Settings › Use Versions: jeder Speicherstand einer Datei bleibt auf diesem Computer erhalten
// (IndexedDB 'ductus-versions', höchstens 30 je Datei); File › Revert To › Browse All Versions… stellt einen wieder her.
import { app, onChange, toast } from './app.js';
import { glyphsText, openText } from './io.js';
import { dialog } from './main.js';
import { replaceCmd, addToMenu } from './extras.js';

const MAX = 30;
let dbp = null;
function db() { return dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('ductus-versions', 1); r.onupgradeneeded = () => { const s = r.result.createObjectStore('v', { keyPath: 'id', autoIncrement: true }); s.createIndex('file', 'file'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); }
export async function listVersions(file) { const d = await db(); return new Promise((res) => { const out = []; const rq = d.transaction('v').objectStore('v').index('file').openCursor(IDBKeyRange.only(file)); rq.onsuccess = () => { const c = rq.result; if (c) { out.push(c.value); c.continue(); } else res(out.sort((a, b) => b.at - a.at)); }; rq.onerror = () => res(out); }); }
export async function storeVersion(file, text) {
  const d = await db(); const L = await listVersions(file); if (L[0] && L[0].text === text) return false;
  await new Promise((res) => { const tx = d.transaction('v', 'readwrite'); const st = tx.objectStore('v'); st.add({ file, at: Date.now(), text, size: text.length }); for (const old of L.slice(MAX - 1)) st.delete(old.id); tx.oncomplete = res; tx.onerror = res; });
  return true;
}
async function browse() {
  const file = app.fileName || 'Untitled.glyphs'; const L = await listVersions(file);
  if (!L.length) { toast(app.settings.useVersions ? 'No saved versions of “' + file + '” yet.' : 'Turn on Settings › User Settings › Use Versions to keep earlier versions.', 'info', 5000); return; }
  const fmt = (t) => new Date(t).toLocaleString();
  const r = await dialog('Versions of “' + file + '”', '<div class="verList">' + L.map((v, i) => '<label class="chk"><input type="radio" name="verPick" value="' + i + '"' + (i === 0 ? ' checked' : '') + '> ' + fmt(v.at) + ' <span class="muted">' + Math.round(v.size / 1024) + ' KB</span></label>').join('') + '</div><div class="hint">Restoring opens that state as unsaved changes; your current file stays as it is until you save.</div>', [{ label: 'Cancel' }, { label: 'Restore', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const i = +(document.querySelector('[name="verPick"]:checked') || { value: 0 }).value; const v = L[i];
  const h = app.fileHandle; openText(v.text, file, h); app.savedRev = -1; toast('Version from ' + fmt(v.at) + ' restored.', 'ok');
}
export function initVersions() {
  onChange((w) => { if (w === 'saved' && app.settings.useVersions && app.font) { try { storeVersion(app.fileName || 'Untitled.glyphs', glyphsText()).catch(() => {}); } catch (e) { /* */ } } });
  replaceCmd('browseVersions', 'File', 'Browse All Versions…', '', browse, { syn: 'versions history restore earlier revert to' });
  addToMenu('File', ['browseVersions']);
  window.__ffVersions = { listVersions, storeVersion };
}
