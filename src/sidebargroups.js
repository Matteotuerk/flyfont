// Ductus – Groups.plist über Custom GlyphData (Import/Remove). Die eigentliche Seitenleisten-Logik steckt in groupsplist.js
// (gemeinsames Format in app.settings.sidebarGroups: { file, categories, languages }).
import { app, saveSettings, toast } from './app.js';
import { parseGroups, installGroups } from './groupsplist.js';
import { refresh } from './fontview.js';

export async function importGroupsFile(file) {
  const g = parseGroups(await file.text()); const list = (app.settings.sidebarGroups || []).filter((x) => x.file !== file.name);
  list.push({ file: file.name, ...g }); app.settings.sidebarGroups = list; saveSettings(); installGroups(); if (app.font) refresh();
  const n = g.categories.length + g.languages.length; toast(n + ' sidebar entr' + (n === 1 ? 'y' : 'ies') + ' from “' + file.name + '”.', 'ok'); return g;
}
export function clearGroups() { app.settings.sidebarGroups = []; saveSettings(); installGroups(); if (app.font) refresh(); }
export function initSidebarGroups() {
  /* ältere Einstellungen ({ file, data }) ins gemeinsame Format bringen */
  const G = app.settings.sidebarGroups || []; if (G.some((x) => x.data)) { app.settings.sidebarGroups = G.map((x) => (x.data ? { file: x.file, ...x.data } : x)); saveSettings(); installGroups(); if (app.font) refresh(); }
  if (typeof window !== 'undefined') window.__ffGroups = { ...(window.__ffGroups || {}), importText: (t, n) => importGroupsFile({ name: n, text: async () => t }), clearGroups };
}
