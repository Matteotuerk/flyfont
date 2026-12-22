// Ductus – eigene Einträge für „Categories“ und „Languages“ in der Seitenleiste der Übersicht aus Groups.plist
// (Format nach glyphsapp.com/learn „Custom sidebar entries in font view“: categories/languages, name, subGroup, list, script).
// Unter Windows gibt es keinen Glyphs-Info-Ordner: die Dateien werden mit Glyph › Load Sidebar Groups… geladen und bleiben in den Einstellungen.
import { app, cmd, saveSettings, toast } from './app.js';
import { CATS, customMatchers, customItems, refresh as refreshFont, setItemsHooks } from './fontview.js';
import { LANGS } from './charsets.js';
import { addToMenu } from './extras.js';
import * as GW from '../engine/fontbuilder.js';

const slug = (s) => String(s).replace(/[^A-Za-z0-9]+/g, '_');
/* Eintrag „list“ (Glyphs 3) oder „coverage“ (Glyphs 2): Glyphennamen oder einzelne Zeichen */
const listOf = (e) => (e.list || e.coverage || []).map(String);
export function parseGroups(text) {
  const d = GW.parsePlist(text); const norm = (e) => ({ name: String(e.name || 'Group'), script: e.script || null, list: listOf(e), sub: (e.subGroup || []).map(norm) });
  return { categories: (d.categories || []).map(norm), languages: (d.languages || []).map(norm) };
}
function itemsOf(names) { const f = app.font; const seen = new Set(); const out = [];
  for (const n of names) { let nm = n; if ([...n].length === 1) nm = f.glyphForChar(n); if (seen.has(nm)) continue; seen.add(nm); const g = f.glyph(nm); out.push(g || { name: nm, unicode: [...n].length === 1 ? n.codePointAt(0) : (GW.glyphInfo(nm) || {}).unicode ?? null, layers: {}, missing: true }); }
  return out; }
const allNames = (e) => e.list.concat(...e.sub.map(allNames));
const BASE_LANGS = LANGS.length; /* eingebaute Sprachen bleiben, eigene kommen dahinter */
export function installGroups() {
  for (let i = CATS.length - 1; i >= 0; i--) if (CATS[i].groupsPlist) CATS.splice(i, 1);
  for (const k of [...customMatchers.keys()]) if (k.startsWith('cg:')) { customMatchers.delete(k); customItems.delete(k); }
  LANGS.splice(BASE_LANGS);
  const G = app.settings.sidebarGroups || []; let at = CATS.findIndex((c) => c.group); if (at < 0) at = CATS.length;
  for (const file of G) {
    for (const e of file.categories || []) { const id = 'cg:' + slug(e.name); const names = allNames(e);
      customMatchers.set(id, (g) => names.includes(g.name) || (g.unicode != null && names.includes(String.fromCodePoint(g.unicode)))); customItems.set(id, () => itemsOf(names));
      const sub = e.sub.map((s) => { const sid = id + '/' + slug(s.name); const sn = allNames(s); customMatchers.set(sid, (g) => sn.includes(g.name) || (g.unicode != null && sn.includes(String.fromCodePoint(g.unicode)))); customItems.set(sid, () => itemsOf(sn)); return { id: sid, label: s.name, groupsPlist: true }; });
      CATS.splice(at++, 0, { id, label: e.name, groupsPlist: true, ...(sub.length ? { sub } : {}) }); }
    for (const e of file.languages || []) { const lid = 'cg_' + slug(e.name);
      LANGS.push({ id: lid, label: e.name, groupsPlist: true, names: allNames(e), sub: (e.sub.length ? e.sub : [{ name: 'All', list: e.list, sub: [] }]).map((s) => ({ id: slug(s.name), label: s.name, chars: '', names: allNames(s) })) }); }
  }
}
/* Sprachen-Einträge mit Namenslisten (setItems fragt hier zuerst) */
export function groupLangItems(id) { const [l, sub] = id.slice(5).split('/'); const L = LANGS.find((x) => x.id === l && x.groupsPlist); if (!L) return null; if (!sub) return itemsOf(L.names); const S = L.sub.find((x) => x.id === sub); return S ? itemsOf(S.names) : []; }
async function loadDlg() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.plist'; inp.multiple = true;
  const files = await new Promise((r) => { inp.onchange = () => r([...inp.files]); inp.click(); }); if (!files.length) return;
  const out = (app.settings.sidebarGroups || []).filter((x) => !files.some((f) => f.name === x.file)); let n = 0;
  for (const f of files) { try { const g = parseGroups(await f.text()); out.push({ file: f.name, ...g }); n += g.categories.length + g.languages.length; } catch (e) { toast('Could not read ' + f.name + ': ' + e.message, 'err', 5000); } }
  app.settings.sidebarGroups = out; saveSettings(); installGroups(); refreshFont(); toast(n + ' sidebar entr' + (n === 1 ? 'y' : 'ies') + ' added from ' + files.map((f) => f.name).join(', ') + '.', 'ok', 3500);
}
export function initGroupsPlist() {
  cmd('loadSidebarGroups', 'Glyph', 'Load Sidebar Groups (Groups.plist)…', '', loadDlg, { syn: 'groups plist categories languages sidebar custom entries' });
  cmd('clearSidebarGroups', 'Glyph', 'Remove Sidebar Groups', '', () => { app.settings.sidebarGroups = []; saveSettings(); installGroups(); refreshFont(); }, { enabled: () => !!(app.settings.sidebarGroups || []).length });
  addToMenu('Glyph', ['loadSidebarGroups', 'clearSidebarGroups']);
  setItemsHooks.push((cat) => (cat && cat.startsWith('lang:cg_') ? groupLangItems(cat) : null));
  installGroups(); if (typeof window !== 'undefined') window.__ffGroups = { ...(window.__ffGroups || {}), parseGroups, installGroups };
}
