// File › Import › Features…: eine .fea-Datei (AFDKO) in den Feature-Code übernehmen.
// Gleichnamige Features, Klassen, Lookups und Tabellen werden ersetzt, neue ergänzt – oder der ganze Code ersetzt.
import { app, toast, changed, editFont } from './app.js';
import { dialog } from './main.js';
import { replaceCmd } from './extras.js';

// Code in Bausteine zerlegen: {kind, key, start, end}; Kommentare (#…) werden beim Klammern-Zählen übersprungen
export function feaItems(code) {
  const s = String(code || ''); const out = []; let i = 0; const n = s.length;
  const skipWs = (k) => { for (;;) { while (k < n && /\s/.test(s[k])) k++; if (s[k] === '#') { while (k < n && s[k] !== '\n') k++; continue; } return k; } };
  const block = (k) => { // ab „{“ bis zur passenden „}“
    let depth = 0; for (; k < n; k++) { const c = s[k]; if (c === '#') { while (k < n && s[k] !== '\n') k++; continue; } if (c === '"') { k++; while (k < n && s[k] !== '"') k++; continue; } if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) return k + 1; } }
    return n;
  };
  while (i < n) {
    i = skipWs(i); if (i >= n) break; const rest = s.slice(i, i + 200); let m;
    if ((m = /^(feature|lookup|table)\s+([\w.\-]+)[^{;]*\{/.exec(rest))) {
      const kind = m[1], key = m[2]; let e = block(i + m[0].length - 1); const tail = /^\s*([\w.\-]+)\s*;/.exec(s.slice(e)); if (tail) e += tail[0].length;
      out.push({ kind, key: kind + ' ' + key, name: key, start: i, end: e }); i = e; continue;
    }
    if ((m = /^@([\w.\-]+)\s*=/.exec(rest))) { const e = s.indexOf(';', i); const end = e < 0 ? n : e + 1; out.push({ kind: 'class', key: '@' + m[1], name: m[1], start: i, end }); i = end; continue; }
    if ((m = /^languagesystem\s+(\w+)\s+(\w+)\s*;/.exec(rest))) { out.push({ kind: 'languagesystem', key: 'ls ' + m[1] + ' ' + m[2], start: i, end: i + m[0].length }); i += m[0].length; continue; }
    if ((m = /^include\s*\(([^)]*)\)\s*;?/.exec(rest))) { out.push({ kind: 'include', key: 'include ' + m[1].trim(), name: m[1].trim(), start: i, end: i + m[0].length }); i += m[0].length; continue; }
    // sonstige Anweisung bis „;“ (oder Block)
    const semi = s.indexOf(';', i), br = s.indexOf('{', i); let end;
    if (br >= 0 && (semi < 0 || br < semi)) { end = block(br); const tail = /^\s*[\w.\-]*\s*;/.exec(s.slice(end)); if (tail) end += tail[0].length; } else end = semi < 0 ? n : semi + 1;
    out.push({ kind: 'other', key: null, start: i, end }); i = end;
  }
  return out.map((it) => ({ ...it, text: s.slice(it.start, it.end) }));
}

export function mergeFea(existing, incoming, mode = 'merge') {
  if (mode === 'replace') return String(incoming || '').trim() + '\n';
  let s = String(existing || ''); const add = feaItems(incoming).filter((it) => it.kind !== 'include');
  const pre = [], post = []; let replaced = 0;
  for (const it of add) {
    const cur = it.key ? feaItems(s).find((x) => x.key === it.key) : null;
    if (cur) { if (it.kind !== 'languagesystem') { s = s.slice(0, cur.start) + it.text + s.slice(cur.end); replaced++; } continue; }
    (it.kind === 'feature' ? post : pre).push(it.text);
  }
  if (pre.length) { const first = feaItems(s).find((x) => x.kind === 'feature'); const at = first ? first.start : s.length; s = s.slice(0, at) + pre.join('\n') + '\n' + (first ? '\n' : '') + s.slice(at); }
  if (post.length) s = s.replace(/\s*$/, '') + (s.trim() ? '\n\n' : '') + post.join('\n\n') + '\n';
  return s.replace(/^\s+/, '');
}

export function summarizeFea(code) {
  const it = feaItems(code); const c = (k) => it.filter((x) => x.kind === k);
  return { features: c('feature').map((x) => x.name), classes: c('class').map((x) => x.name), lookups: c('lookup').map((x) => x.name), tables: c('table').map((x) => x.name), includes: c('include').map((x) => x.name), langsys: c('languagesystem').length };
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export async function importFeaDlg(file) {
  if (!app.font) return;
  if (!file) file = await new Promise((res) => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.fea,.txt'; inp.onchange = () => res(inp.files[0] || null); inp.click(); });
  if (!file) return;
  const code = typeof file === 'string' ? file : await file.text(); const name = typeof file === 'string' ? 'features.fea' : file.name;
  try { const I = await import('./feaincludes.js'); I.addInclude(name, code); } catch (e) { /* */ } /* auch als Datei für include(…) verfügbar */
  const sm = summarizeFea(code); const have = feaItems(app.font.project.features || '');
  const same = sm.features.filter((t) => have.some((x) => x.key === 'feature ' + t));
  const list = (lbl, arr) => (arr.length ? '<div><b>' + lbl + '</b> ' + esc(arr.slice(0, 30).join(', ')) + (arr.length > 30 ? ' …' : '') + '</div>' : '');
  const body = '<div class="feaImp"><p>' + esc(name) + '</p>' + list(sm.features.length + ' feature(s):', sm.features) + list(sm.classes.length + ' class(es):', sm.classes) + list(sm.lookups.length + ' lookup(s):', sm.lookups) + list('Tables:', sm.tables) +
    (sm.includes.length ? '<p class="hint">include() statements are not merged: ' + esc(sm.includes.join(', ')) + '. Import those files too – an imported file also serves include() in your own feature code.</p>' : '') +
    '<label class="chk"><input type="radio" name="feaImpM" value="merge" checked> Add to the existing code' + (same.length ? ' (replaces ' + esc(same.join(', ')) + ')' : '') + '</label>' +
    '<label class="chk"><input type="radio" name="feaImpM" value="replace"> Replace all feature code</label></div>';
  const r = await dialog('Import Features', body, [{ label: 'Cancel' }, { label: 'Import', primary: true, value: 'ok' }]);
  if (r !== 'ok') return;
  const mode = (document.querySelector('[name="feaImpM"]:checked') || { value: 'merge' }).value;
  const p = app.font.project; const before = p.features || '';
  const next = mergeFea(before, code, mode);
  editFont('Import Features', () => { p.features = next; }); changed('font');
  toast('Imported ' + sm.features.length + ' feature(s) from “' + name + '”.', 'ok', 5000);
  return { mode, features: sm.features };
}

export function initFeaImport() {
  replaceCmd('importFea', 'File', 'Features…', '', () => importFeaDlg(), { syn: 'opentype code fea import afdko', enabled: () => !!app.font });
  window.__ffFea = { feaItems, mergeFea, summarizeFea, importFeaDlg };
}
