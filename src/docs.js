// Ductus – mehrere offene Dokumente wie in Glyphs (Handbuch: File › New/Open legen ein weiteres Dokument an,
// Window-Menü listet die offenen Dokumente, Save All speichert alle, Compare Fonts/Family wählt aus den offenen Schriften)
import { app, changed, toast, cmd, cmdById, swapUndo, isDirty, editFont } from './app.js';
import { fontHooks, save } from './io.js';
import { MENU_SPEC } from './main.js';

export const docs = []; /* die NICHT aktiven offenen Dokumente */
let seq = 0;
const KEYS = ['font', 'fileName', 'fileHandle', 'packageDir', 'ufoSource', 'docPath', 'docPathName', 'savedRev', 'master', 'tabs', 'tab', 'bgEdit'];
function snapshot() {
  const d = { id: app.docId || (app.docId = ++seq) }; for (const k of KEYS) d[k] = app[k];
  d.sel = new Set(app.sel); d.fontSel = new Set(app.fontSel); d.undo = swapUndo(null); return d;
}
function restore(d) {
  for (const k of KEYS) app[k] = d[k]; app.docId = d.id;
  app.sel = new Set(d.sel || []); app.fontSel = new Set(d.fontSel || []); swapUndo(d.undo);
}
/* leeres, unberührtes Startdokument wird ersetzt statt aufgehoben */
let blank = null; export function markBlank() { blank = app.font; }
export function isBlank() { return app.font === blank && !isDirty() && app.tabs.length <= 1; }
const sameDoc = (name, handle) => name === app.fileName && (!handle || !app.fileHandle || handle === app.fileHandle);
fontHooks.before.push((f, name, handle) => {
  if (!app.font || app.font === f || isBlank() || sameDoc(name, handle)) return; /* Revert/Version/erneut öffnen: dasselbe Dokument */
  const d = snapshot(); docs.push(d); app.docId = ++seq; changed('docs');
});
/* alle offenen Dokumente: aktives zuerst nicht umsortieren – Reihenfolge wie geöffnet */
export function allDocs() { const cur = { id: app.docId || (app.docId = ++seq), font: app.font, fileName: app.fileName, current: true, master: app.master }; return [...docs, cur].sort((a, b) => a.id - b.id); }
export function docLabel(d) { return String(d.fileName || 'Untitled').replace(/\.(glyphs|glyphspackage)$/i, '') + (d.current ? (isDirty() ? ' •' : '') : (d.font.rev !== d.savedRev ? ' •' : '')); }
export function switchDoc(id) {
  const i = docs.findIndex((d) => d.id === id); if (i < 0) return false;
  const next = docs.splice(i, 1)[0]; docs.push(snapshot()); restore(next);
  changed('font'); window.dispatchEvent(new CustomEvent('ff-fontloaded', { detail: { switched: true } })); return true;
}
/* Close: das aktive Dokument schließen und zum zuletzt benutzten wechseln */
export function closeCurrentDoc() {
  if (!docs.length) return false; const next = docs.pop(); swapUndo(null); restore(next);
  changed('font'); window.dispatchEvent(new CustomEvent('ff-fontloaded', { detail: { switched: true } })); return true;
}
export const anyDirty = () => isDirty() || docs.some((d) => d.font.rev !== d.savedRev);
export function nextUntitled() { const used = new Set(allDocs().map((d) => d.fileName)); if (!used.has('Untitled.glyphs') || isBlank()) return 'Untitled.glyphs'; let n = 2; while (used.has('Untitled ' + n + '.glyphs')) n++; return 'Untitled ' + n + '.glyphs'; }
/* Save All: jedes geänderte Dokument speichern */
export async function saveAll() {
  const start = app.docId; let n = 0;
  for (const d of [...docs]) { if (d.font.rev === d.savedRev) continue; switchDoc(d.id); if (await save(false)) n++; }
  if (app.docId !== start) switchDoc(start);
  if (isDirty()) { if (await save(false)) n++; }
  toast(n ? n + ' document' + (n > 1 ? 's' : '') + ' saved.' : 'All documents are saved.', 'ok', 2000); return n;
}
export function initDocs() {
  markBlank(); /* das Startdokument (noch nichts geöffnet) */
  window.__ffDocs = { docs, allDocs, switchDoc, saveAll, editFont };
  cmdById.get('saveAll') && Object.assign(cmdById.get('saveAll'), { run: saveAll, enabled: () => anyDirty() });
  const ids = []; for (let k = 0; k < 9; k++) {
    const id = 'docWin' + k; ids.push(id);
    cmd(id, 'Window', () => { const d = docs.slice().sort((a, b) => a.id - b.id)[k]; return d ? docLabel(d) : ''; }, '', () => { const d = docs.slice().sort((a, b) => a.id - b.id)[k]; if (d) switchDoc(d.id); }, { enabled: () => k < docs.length, hideDisabled: true, syn: 'open documents window switch font' });
  }
  /* direkt unter dem aktuellen Dokument (docWindow, menuextras.js wird nachgeladen) */
  let tries = 0; const put = () => { const L = MENU_SPEC.Window; if (!L) return; const i = L.indexOf('docWindow'); if (i < 0 && tries++ < 100) { setTimeout(put, 50); return; } for (const id of ids) { const j = L.indexOf(id); if (j >= 0) L.splice(j, 1); } if (i < 0) L.push(...ids); else { L.splice(L.indexOf('docWindow') + 1, 0, ...ids); const c = cmdById.get('docWindow'); if (c) c.label = () => '✓ ' + docLabel({ fileName: app.fileName, current: true }); } }; put();
  window.addEventListener('beforeunload', (e) => { if (docs.some((d) => d.font.rev !== d.savedRev)) { e.preventDefault(); e.returnValue = ''; } });
}
