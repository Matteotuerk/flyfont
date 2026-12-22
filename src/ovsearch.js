// Ductus – Suchfeld der Übersicht wie Glyphs: Lupen-Menü mit Match Case, Regular Expression und den Feldern Name, Unicode, Note
import { app, saveSettings } from './app.js';
/* S8 (Glyphs 4): Match Case, Regular Expression und GENAU EIN Feld – Name, Unicode oder Note */
const DEF = { matchCase: false, regex: false, field: 'name' };
export const searchOpts = () => { const o = Object.assign({}, DEF, app.settings.searchOpts || {}); if (!['name', 'unicode', 'note'].includes(o.field)) o.field = 'name'; o.name = o.field === 'name'; o.unicode = o.field === 'unicode'; o.note = o.field === 'note'; o.tags = false; return o; };
export function searchMatch(g, raw) {
  const o = searchOpts(); const q = String(raw || '').trim(); if (!q) return true;
  let test;
  if (o.regex) { let re; try { re = new RegExp(q, o.matchCase ? '' : 'i'); } catch (e) { return false; } test = (s) => re.test(s); }
  else { const qq = o.matchCase ? q : q.toLowerCase(); test = (s) => (o.matchCase ? s : s.toLowerCase()).includes(qq); }
  if (o.name && test(g.name)) return true;
  if (o.unicode && g.unicode != null) { const h = g.unicode.toString(16).toUpperCase().padStart(4, '0'); const qu = q.replace(/^(u\+|uni|0x)/i, '').toUpperCase();
    if (String.fromCodePoint(g.unicode) === q || h === qu.padStart(4, '0') || (o.regex && test(h))) return true; }
  if (o.note && g.extra && g.extra.note && test(String(g.extra.note))) return true;
  if (o.tags && g.extra && g.extra.tags && [].concat(g.extra.tags).some((t) => test(String(t)))) return true;
  return false;
}
// Lupe anklicken: Menü mit Häkchen
export function initSearchMenu(refresh) {
  const inp = document.getElementById('fontSearch'); if (!inp) return; const lbl = inp.closest('label'); const ico = lbl && lbl.querySelector('svg'); if (!ico || ico.dataset.menu) return; ico.dataset.menu = '1';
  ico.style.cursor = 'pointer'; ico.setAttribute('title', 'Search options'); ico.id = 'fontSearchOpts';
  const mark = () => { const o = searchOpts(); lbl.classList.toggle('opts', o.matchCase || o.regex || o.field !== 'name'); inp.placeholder = 'Search ' + ({ name: 'Name', unicode: 'Unicode', note: 'Note' }[o.field]) + (o.regex ? ' (regex)' : ''); };
  mark();
  ico.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation();
    let m = document.getElementById('searchMenu'); if (m) { m.remove(); return; }
    m = document.createElement('div'); m.id = 'searchMenu'; m.className = 'feaPop searchMenu'; const r = ico.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = (r.bottom + 6) + 'px';
    const o = searchOpts(); const c = (k, l) => '<label class="chk"><input type="checkbox" data-so="' + k + '"' + (o[k] ? ' checked' : '') + '> ' + l + '</label>';
    const r2 = (k, l) => '<label class="chk"><input type="radio" name="soField" data-sf="' + k + '"' + (o.field === k ? ' checked' : '') + '> ' + l + '</label>'; m.innerHTML = r2('name', 'Name') + r2('unicode', 'Unicode') + r2('note', 'Note') + '<div class="msep"></div>' + c('matchCase', 'Match Case') + c('regex', 'Regular Expression');
    document.body.appendChild(m); { const mr = m.getBoundingClientRect(); if (mr.bottom > innerHeight - 6) m.style.top = Math.max(6, r.top - 6 - mr.height) + 'px'; if (mr.right > innerWidth - 6) m.style.left = Math.max(6, innerWidth - 6 - mr.width) + 'px'; } /* am Feld, nie unter dem Fensterrand */
    m.onchange = (ev) => { const f = ev.target.dataset.sf; const k = ev.target.dataset.so; if (!k && !f) return; const s = { matchCase: searchOpts().matchCase, regex: searchOpts().regex, field: searchOpts().field }; if (f) s.field = f; else s[k] = ev.target.checked; app.settings.searchOpts = s; saveSettings(); mark(); refresh(); };
    setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target) && ev.target !== ico) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  });
}
