// Ductus – eigene Seitenleisten-Einträge aus Groups.plist (Glyphs: Datei im Info-Ordner; Schlüssel categories / languages,
// Einträge mit name, list (Glyphennamen oder bei CJK Zeichen) oder subGroup, optional script). Bei uns: Glyph Info › Custom GlyphData… › Import Groups.plist.
import { app, saveSettings, toast } from './app.js';
import { CATS, customItems, customMatchers, refresh } from './fontview.js';
import { LANGS } from './charsets.js';
import * as GW from '../engine/fontbuilder.js';

const addedLang = [];
const asList = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,]+/) : []).map((x) => String(x).trim()).filter(Boolean);
const nameOf = (F, it) => ([...it].length === 1 && F ? F.glyphForChar(it) : it);
function charOf(F, it) { if ([...it].length === 1) return it; const g = F && F.glyph(it); const u = g && g.unicode != null ? g.unicode : (GW.glyphInfo(it) || {}).unicode; return u != null ? String.fromCodePoint(u) : ''; }

export function parseGroups(text) {
  const d = GW.parsePlist(text); if (!d || typeof d !== 'object') throw new Error('Not a property list.');
  const norm = (e) => ({ name: String(e.name || 'Untitled'), list: asList(e.list || e.coverage), script: e.script || '', sub: Array.isArray(e.subGroup) ? e.subGroup.map(norm) : [] });
  const out = { categories: Array.isArray(d.categories) ? d.categories.map(norm) : [], languages: Array.isArray(d.languages) ? d.languages.map(norm) : [] };
  if (!out.categories.length && !out.languages.length) throw new Error('No “categories” or “languages” entries found.'); return out;
}
// alle gespeicherten Gruppen in CATS / LANGS eintragen (vorher eigene entfernen)
export function applyGroups() {
  for (let i = CATS.length - 1; i >= 0; i--) if (CATS[i].userGroup) CATS.splice(i, 1);
  for (const L of addedLang.splice(0)) { const i = LANGS.indexOf(L); if (i >= 0) LANGS.splice(i, 1); }
  const files = app.settings.sidebarGroups || []; let at = CATS.findIndex((c) => c.group); if (at < 0) at = CATS.length;
  const F = () => app.font;
  const reg = (id, names) => { customMatchers.set(id, (g) => names().includes(g.name)); customItems.set(id, () => names().map((n) => (F() && F().glyph(n)) || { name: n, unicode: (GW.glyphInfo(n) || {}).unicode ?? null, layers: {}, missing: true })); };
  let k = 0;
  for (const f of files) for (const e of f.data.categories || []) {
    const id = 'grp:' + (k++) + ':' + e.name; const subs = e.sub.map((s, j) => ({ id: id + '/' + j, label: s.name, list: s.list }));
    const C = { id, label: e.name, userGroup: true, sub: subs.length ? subs.map((s) => ({ id: s.id, label: s.label })) : undefined };
    CATS.splice(at++, 0, C);
    const own = () => (subs.length ? [...new Set(subs.flatMap((s) => s.list))] : e.list).map((x) => nameOf(F(), x));
    reg(id, own); for (const s of subs) reg(s.id, () => s.list.map((x) => nameOf(F(), x)));
  }
  for (const f of files) for (const e of f.data.languages || []) {
    const subs = e.sub.length ? e.sub : [{ name: 'All', list: e.list }];
    const L = { id: 'grp' + (k++) + '_' + e.name.replace(/[^\w]+/g, ''), label: e.name, userGroup: true, sub: subs.map((s, j) => ({ id: 's' + j, label: s.name, get chars() { return s.list.map((x) => charOf(F(), x)).filter(Boolean).join(''); } })) };
    LANGS.push(L); addedLang.push(L);
  }
}
export async function importGroupsFile(file) {
  const data = parseGroups(await file.text()); const list = (app.settings.sidebarGroups || []).filter((x) => x.file !== file.name);
  list.push({ file: file.name, data }); app.settings.sidebarGroups = list; saveSettings(); applyGroups(); if (app.font) refresh();
  toast((data.categories.length + data.languages.length) + ' sidebar entr' + (data.categories.length + data.languages.length === 1 ? 'y' : 'ies') + ' from “' + file.name + '”.', 'ok'); return data;
}
export function clearGroups() { app.settings.sidebarGroups = []; saveSettings(); applyGroups(); if (app.font) refresh(); }
export function initSidebarGroups() { applyGroups(); if (app.font && (app.settings.sidebarGroups || []).length) refresh(); window.__ffGroups = { parseGroups, applyGroups, importText: (t, n) => importGroupsFile({ name: n, text: async () => t }), clearGroups }; }
