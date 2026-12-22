// Ductus – Character Picker (Handbuch „Entering Text“: ⌘⌃Leertaste öffnet die Zeichenauswahl des Systems).
// Windows hat dafür nur Win+. (nicht abfangbar); Ductus bringt eine eigene Auswahl: Edit › Character Picker…,
// im Text-Werkzeug auch Strg+Alt+Leertaste. Suche nach Zeichen, Glyphenname oder Unicode (z. B. 00E4); Klick fügt an der Schreibmarke ein.
import { app, cmd, curTab } from './app.js';
import { insertText } from './editview.js';
import { dialog } from './main.js';
import { addToMenu } from './extras.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function entries(q) {
  q = (q || '').trim(); const ql = q.toLowerCase(); const out = [];
  const hex = /^(?:u\+|uni|0x)?([0-9a-f]{4,6})$/i.exec(q); if (hex) { const ch = String.fromCodePoint(parseInt(hex[1], 16)); out.push({ ch, name: app.font.glyphForChar(ch) }); }
  if ([...q].length === 1) out.push({ ch: q, name: app.font.glyphForChar(q) });
  for (const g of app.font.glyphs) { if (g.unicode == null || out.length > 400) continue; const ch = String.fromCodePoint(parseInt(g.unicode, 16)); if (!ql || g.name.toLowerCase().includes(ql) || String(g.unicode).toLowerCase() === ql) out.push({ ch, name: g.name }); }
  const seen = new Set(); return out.filter((x) => x.name && !seen.has(x.name) && seen.add(x.name));
}
export async function charPicker() {
  const t = curTab(); if (!t || t.type !== 'edit') return;
  const grid = (q) => entries(q).map((x) => '<button class="cpCell" data-cpn="' + esc(x.name) + '" title="' + esc(x.name) + '">' + esc(x.ch) + '</button>').join('') || '<div class="muted">No match.</div>';
  const pr = dialog('Character Picker', '<input id="cpQ" placeholder="Character, glyph name or Unicode (e.g. 00E4)" spellcheck="false"><div class="cpGrid" id="cpGrid">' + grid('') + '</div><div class="hint">Click inserts the glyph at the text cursor; the picker stays open.</div>', [{ label: 'Done', primary: true }]);
  const G = document.getElementById('cpGrid'); const Q = document.getElementById('cpQ');
  Q.addEventListener('input', () => { G.innerHTML = grid(Q.value); });
  G.addEventListener('click', (e) => { const b = e.target.closest('[data-cpn]'); if (!b) return; if (app.tool !== 'text') { const c = window.__ff && window.__ff.setTool; if (c) c('text'); } insertText([b.dataset.cpn]); });
  return pr;
}
export function initCharPicker() {
  cmd('charPicker', 'Edit', 'Character Picker…', '', charPicker, { enabled: () => curTab() && curTab().type === 'edit', syn: 'emoji symbols special characters unicode insert' });
  addToMenu('Edit', ['charPicker']);
  window.addEventListener('keydown', (e) => { if (e.code !== 'Space' || !e.ctrlKey || !e.altKey || e.shiftKey || app.tool !== 'text' || !curTab() || curTab().type !== 'edit') return; const ae = document.activeElement; if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return; e.preventDefault(); e.stopImmediatePropagation(); charPicker(); }, true);
}
