// Ductus – Menüpunkte aus dem Bedien-Abgleich (Glyphs 4): New Project, Export All, Page Setup, Glyph Panel,
// Fensterliste, Help (Hilfe, Copy Diagnostics, Website, Feedback, Change Log, About)
import { app, toast, saveSettings, curTab, commands } from './app.js';
import { replaceCmd, addToMenu } from './extras.js';
import { dialog, openEdit, MENU_SPEC } from './main.js';
import { runExport, exportDir } from './exportdlg.js';
import { insertText } from './editview.js';
import * as PJ from './glyphsproject.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VERSION = '0.1.0';
async function version() { try { const W = await import('./winapp.js'); return await W.appVersion(); } catch (e) { return VERSION; } }

/* Export All (Strg+Alt+E): alles Offene mit den zuletzt gewählten Export-Einstellungen, ohne Dialog */
export async function exportAll() {
  const o = Object.assign({ tab: 'otf', flavor: 'cff', woff: true, woff2: true, removeOverlap: true, autohint: true, check: false }, app.settings.exportOpts || {}, { check: false });
  const dir = o.useDir ? await exportDir() : null; let n = 0;
  /* Handbuch: Export All exportiert alle geöffneten Schriften mit den zuletzt benutzten Einstellungen (wie Save All durch die Dokumente gehen) */
  const D = await import('./docs.js'); const start = app.docId; const ids = D.docs.map((d) => d.id);
  const one = async () => { if (!app.font) return; const inst = (app.font.project.instances || []).filter((x) => x.exports !== false); const r = await runExport(o, inst, dir); if (r && r.files) n += r.files.length; };
  await one(); for (const id of ids) { if (D.switchDoc(id)) await one(); } if (ids.length && app.docId !== start) D.switchDoc(start);
  if (PJ && window.__ffProject && window.__ffProject.current && document.getElementById('projWin') && !document.getElementById('projWin').hidden) { const r = await PJ.exportProject(); if (r && r.files) n += r.files.length; }
  return n;
}

/* Page Setup: Papierformat, Ausrichtung, Ränder für File › Print */
const PAPER = { A4: '210mm 297mm', A5: '148mm 210mm', A3: '297mm 420mm', Letter: '8.5in 11in', Legal: '8.5in 14in' };
export function applyPageCSS() {
  const s = app.settings.pageSetup || {}; let el = document.getElementById('pageSetupCss'); if (!el) { el = document.createElement('style'); el.id = 'pageSetupCss'; document.head.appendChild(el); }
  const sz = PAPER[s.paper || 'A4'] || PAPER.A4; const [w, h] = sz.split(' '); const land = s.orient === 'landscape';
  el.textContent = '@page { size: ' + (land ? h + ' ' + w : w + ' ' + h) + '; margin: ' + (+s.margin >= 0 ? +s.margin : 12) + 'mm; }' + (+s.scale && +s.scale !== 100 ? ' @media print { body { zoom: ' + +s.scale / 100 + '; } }' : '');
}
async function pageSetup() {
  const s = Object.assign({ paper: 'A4', orient: 'portrait', margin: 12, scale: 100 }, app.settings.pageSetup || {});
  const r = await dialog('Page Setup', '<label class="fl">Paper Size<select id="psPaper">' + Object.keys(PAPER).map((k) => '<option' + (k === s.paper ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label>' +
    '<p class="exLbl">Orientation</p><label class="chk"><input type="radio" name="psO" value="portrait"' + (s.orient !== 'landscape' ? ' checked' : '') + '> Portrait</label><label class="chk"><input type="radio" name="psO" value="landscape"' + (s.orient === 'landscape' ? ' checked' : '') + '> Landscape</label>' +
    '<label class="fl">Margins (mm)<input id="psMargin" type="number" value="' + s.margin + '" min="0" max="60"></label><label class="fl">Scale (%)<input id="psScale" type="number" value="' + s.scale + '" min="10" max="400"></label>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return;
  app.settings.pageSetup = { paper: document.getElementById('psPaper').value, orient: (document.querySelector('[name="psO"]:checked') || { value: 'portrait' }).value, margin: +document.getElementById('psMargin').value || 0, scale: +document.getElementById('psScale').value || 100 };
  saveSettings(); applyPageCSS();
}

/* Glyph Panel: schwebende Liste aller Glyphen; Klick setzt die Glyphe in den Text, Doppelklick öffnet sie */
export function toggleGlyphPanel() {
  let p = document.getElementById('glyphPanel'); if (p) { p.remove(); return; }
  p = document.createElement('div'); p.id = 'glyphPanel'; p.className = 'glyphPanel';
  p.innerHTML = '<div class="gpHead"><b>Glyphs</b><input id="gpSearch" placeholder="Search" spellcheck="false"><button class="pjX" data-gp="close" title="Close">×</button></div><div class="gpGrid" id="gpGrid"></div>';
  document.body.appendChild(p);
  const fill = () => { const q = document.getElementById('gpSearch').value.trim().toLowerCase(); const g = app.font ? app.font.glyphs.filter((x) => !q || x.name.toLowerCase().includes(q) || (x.unicode != null && x.unicode.toString(16).padStart(4, '0').includes(q))) : [];
    document.getElementById('gpGrid').innerHTML = g.slice(0, 2000).map((x) => '<button class="gpCell" data-gn="' + esc(x.name) + '" title="' + esc(x.name) + '">' + (x.unicode != null && x.unicode > 32 ? esc(String.fromCodePoint(x.unicode)) : '<small>' + esc(x.name.slice(0, 6)) + '</small>') + '</button>').join(''); };
  fill(); p.addEventListener('input', fill);
  p.addEventListener('click', (e) => { if (e.target.closest('[data-gp="close"]')) { p.remove(); return; } const c = e.target.closest('[data-gn]'); if (!c) return; const n = c.dataset.gn;
    if (e.detail > 1) { openEdit && openEdit([n]); return; } const t = curTab(); if (t && t.type === 'edit') { insertText([n]); window.__ff && window.__ff.changed && window.__ff.changed('text'); } else app.fontSel = new Set([n]); });
  p.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') p.remove(); });
  let d = null; p.querySelector('.gpHead').addEventListener('mousedown', (e) => { if (e.target.closest('input,button')) return; const r = p.getBoundingClientRect(); d = [e.clientX - r.left, e.clientY - r.top]; const mv = (ev) => { p.style.left = ev.clientX - d[0] + 'px'; p.style.top = ev.clientY - d[1] + 'px'; p.style.right = 'auto'; }; const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); }; document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); });
}

/* Help */
const HELP = [
  ['Getting around', 'Font view (all glyphs with sidebar filters), Edit view (tabs with text), Font Info (Ctrl+I), Export (Ctrl+E). Find any command with Help › Find Command.'],
  ['Drawing', 'Select (V), Draw (P), Pencil (B), Primitives (F), Rotate (R), Scale (S), Knife (E), Annotation (A), Hand (Space), Zoom (Z), Measurement (L), Text (T). Double-click a node to switch corner/smooth.'],
  ['Spacing and kerning', 'LSB, RSB and width in the info box below the glyph; metrics keys like =n or =|. Kerning in the Text tool with Ctrl+Alt+arrows, Window › Kerning for the table.'],
  ['Interpolation', 'Masters and axes in Font Info › Masters; instances in Font Info › Exports; Ctrl+Alt+A edits all masters together.'],
  ['Features', 'Font Info › Features: automatic features update with the glyph names; your own code with suggestions, snippets and error lines.'],
  ['Files', 'Opens and saves .glyphs, .glyphspackage and .glyphsproject; imports OTF/TTF/WOFF/UFO; exports OTF, TTF, WOFF/WOFF2, variable fonts and UFO.'],
];
function showHelp() {
  dialog('Ductus Help', '<div class="helpDoc">' + HELP.map(([h, t]) => '<h4>' + esc(h) + '</h4><p>' + esc(t) + '</p>').join('') + '<p class="hint">All shortcuts: Help › Keyboard Shortcuts (F1). Step-by-step test guide: ANLEITUNG.md in the download.</p></div>', [{ label: 'Keyboard Shortcuts', value: 'keys' }, { label: 'Close', primary: true }]).then((r) => { if (r === 'keys' && window.__ff) window.__ff.runCmd('shortcuts'); });
}
export async function diagnostics() {
  const f = app.font; let errs = 0; try { errs = JSON.parse(localStorage.getItem('ductus-errorlog') || '[]').length; } catch (e) { /* */ }
  const lines = ['Ductus ' + (await version()), 'Platform: ' + (window.__TAURI__ ? 'Windows app' : 'Web') + ' · ' + navigator.userAgent, 'Screen: ' + screen.width + '×' + screen.height + ' @' + devicePixelRatio,
    'Font: ' + (f ? (f.project.familyName || '?') + ' · ' + f.glyphs.length + ' glyphs · ' + f.masters.length + ' master(s) · ' + (f.project.instances || []).length + ' instance(s)' : 'none'),
    'Plug-ins disabled: ' + (app.noPlugins ? 'yes' : 'no'), 'Error reports stored: ' + errs, 'Settings keys: ' + Object.keys(app.settings).length];
  return lines.join('\n');
}
async function copyDiagnostics() { const t = await diagnostics(); try { await navigator.clipboard.writeText(t); toast('Diagnostics copied to the clipboard.', 'ok'); } catch (e) { dialog('Diagnostics', '<textarea rows="8" style="width:100%" readonly>' + esc(t) + '</textarea>', [{ label: 'Close', primary: true }]); } }
function openURL(u) { if (window.__TAURI__ && window.__TAURI__.opener) window.__TAURI__.opener.openUrl(u).catch(() => window.open(u, '_blank')); else window.open(u, '_blank', 'noopener'); }
function website() { const u = app.settings.websiteURL; if (u) openURL(u); else toast('The Ductus website is not online yet.', 'info', 4000); }
async function feedback() {
  const r = await dialog('Provide Feedback', '<p>What works well, what is missing, what went wrong?</p><textarea id="fbText" rows="7" style="width:100%" spellcheck="true"></textarea><label class="chk"><input type="checkbox" id="fbDiag" checked> Attach diagnostics (no font data)</label>', [{ label: 'Cancel' }, { label: 'Copy', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; let t = document.getElementById('fbText').value.trim(); if (!t) return; if (document.getElementById('fbDiag').checked) t += '\n\n---\n' + await diagnostics();
  const L = JSON.parse(localStorage.getItem('ductus-feedback') || '[]'); L.push({ at: new Date().toISOString(), text: t }); localStorage.setItem('ductus-feedback', JSON.stringify(L.slice(-50)));
  const mail = app.settings.feedbackMail; if (mail) openURL('mailto:' + encodeURIComponent(mail) + '?subject=' + encodeURIComponent('Ductus feedback') + '&body=' + encodeURIComponent(t));
  try { await navigator.clipboard.writeText(t); } catch (e) { /* */ } toast('Feedback saved and copied' + (mail ? ', mail opened.' : '. Paste it into your message.'), 'ok', 5000);
}
const CHANGES = [
  ['0.1.0', ['Font view sidebar like Glyphs 4: icons, collapsible groups, multiple selection, editable filters', 'New Project (.glyphsproject) with own instances and export', 'AAT morx from the “morx” prefix (all MIF table types)', 'Windows app: Test Install, Adobe Fonts folder, open files from Explorer', 'Import Font / Import Master, CID-keyed CFF (ROS)', 'Feature code editor with suggestions, snippets and notes', 'UFO, WOFF2, variable fonts, metrics and AFM export']],
];
function changeLog() { dialog('Change Log', CHANGES.map(([v, L]) => '<h4>Version ' + esc(v) + '</h4><ul>' + L.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>').join(''), [{ label: 'Close', primary: true }]); }
async function about() {
  dialog('About Ductus', '<div class="aboutBox"><div class="aboutName">Ductus</div><p>Version ' + esc(await version()) + '</p><p>A font editor for Windows and the web.</p><p class="hint">Uses open-source libraries under MIT, BSD and Apache licenses; see LIZENZEN.md.</p></div>', [{ label: 'Copy Diagnostics', value: 'diag' }, { label: 'OK', primary: true }]).then((r) => { if (r === 'diag') copyDiagnostics(); });
}

export function initMenuExtras() {
  replaceCmd('newProject', 'File', 'New Project', '', () => PJ.newProject(), { syn: 'glyphsproject instances export project' });
  replaceCmd('pageSetup', 'File', 'Page Setup…', 'Ctrl+Shift+P', pageSetup, { syn: 'print paper size orientation margins' });
  replaceCmd('glyphPanel', 'Window', 'Glyph Panel', '', toggleGlyphPanel, { syn: 'glyph palette insert character' });
  replaceCmd('exportAll', 'File', 'Export All', 'Ctrl+Alt+E', async () => { const n = await exportAll(); if (!n) toast('Nothing was exported.', 'warn'); }, { enabled: () => !!app.font, syn: 'export all open fonts without dialog' });
  addToMenu('File', ['exportAll']);
  replaceCmd('docWindow', 'Window', () => '✓ ' + (app.fileName || 'Untitled'), '', () => { if (window.__ff) window.__ff.runCmd('fontTab'); }, { syn: 'open documents window list' });
  replaceCmd('projWindow', 'Window', () => (PJ && window.__ffProject.current ? window.__ffProject.current.name : 'Project'), '', () => { const w = document.getElementById('projWin'); if (w) w.hidden = false; }, { enabled: () => !!(window.__ffProject && window.__ffProject.current) });
  addToMenu('Window', ['docWindow', 'projWindow']);
  replaceCmd('helpDoc', 'Help', 'Ductus Help', '', showHelp, { syn: 'help manual handbook documentation' });
  replaceCmd('copyDiag', 'Help', 'Copy Diagnostics', '', copyDiagnostics, { syn: 'diagnostics system info support' });
  replaceCmd('website', 'Help', 'Website', '', website);
  replaceCmd('feedback', 'Help', 'Provide Feedback…', '', feedback, { syn: 'feedback suggestion bug report' });
  replaceCmd('changeLog', 'Help', 'Change Log', '', changeLog, { syn: 'what is new release notes version history' });
  replaceCmd('about', 'Help', 'About Ductus', '', about, { syn: 'version about info' });
  /* Glyphs-Reihenfolge: Hilfe zuerst, dann Kürzel; Diagnose/Website/Feedback/Change Log danach; About (Windows: im Help-Menü) am Ende */
  { const H = MENU_SPEC.Help; if (!H.includes('helpDoc')) H.unshift('helpDoc'); const at = H.indexOf('shortcuts') + 1; for (const [k, id] of ['copyDiag', 'website', 'feedback', 'changeLog'].entries()) if (!H.includes(id)) H.splice(at + k, 0, id); }
  addToMenu('Help', ['about']);
  applyPageCSS();
}
