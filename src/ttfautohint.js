// Ductus – TrueType-Autohinting mit dem externen Programm ttfautohint (GPL, darum nicht eingebaut:
// die Windows-App ruft das separat installierte Programm auf). Window › TrueType Autohint… stellt es ein,
// der Export (TTF und Webfont) hintet dann jede statische TrueType-Datei damit.
import { applyTTTables } from './ttasm.js';
import { app, editFont, cmd, toast, saveSettings } from './app.js';
import { exportFonts } from './io.js';
import { makeWOFF } from '../engine/fontbuilder.js';
import { dialog } from './main.js';
import { sbixPostExport } from './sbix.js';
import { instructTTF } from './ttinstruct.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const tauri = () => (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) || null;
export const hooksTTFA = { invoke: null }; // Tests können hier ein Ersatz-Programm einhängen
const invoke = () => hooksTTFA.invoke || tauri();
export const ttfaAvailable = () => !!invoke();

// Optionen-Text wie im Glyphs-Parameter „TTFAutohint options“ (Kommandozeile von ttfautohint)
export function splitArgs(s) { const out = []; const re = /"([^"]*)"|'([^']*)'|(\S+)/g; let m; while ((m = re.exec(s || ''))) out.push(m[1] ?? m[2] ?? m[3]); return out; }
const FIELDS = [
  { k: 'l', long: 'hinting-range-min', lbl: 'Hinting range min (ppem)', def: 8, num: true },
  { k: 'r', long: 'hinting-range-max', lbl: 'Hinting range max (ppem)', def: 50, num: true },
  { k: 'G', long: 'hinting-limit', lbl: 'Hinting limit (ppem, 0 = none)', def: 200, num: true },
  { k: 'x', long: 'increase-x-height', lbl: 'Increase x-height up to (ppem, 0 = off)', def: 14, num: true },
  { k: 'D', long: 'default-script', lbl: 'Default script', def: 'latn' },
  { k: 'f', long: 'fallback-script', lbl: 'Fallback script', def: 'none' },
  { k: 'w', long: 'strong-stem-width', lbl: 'Strong stem width for (g = GDI, D = DirectWrite, G = grayscale)', def: 'G' },
];
const FLAGS = [
  { k: 'W', long: 'windows-compatibility', lbl: 'Windows compatibility (clip at usWinAscent/Descent)' },
  { k: 's', long: 'symbol', lbl: 'Symbol font (no script detection, for icons)' },
  { k: 'c', long: 'composites', lbl: 'Hint composite glyphs as a whole' },
  { k: 'n', long: 'no-info', lbl: 'Do not add ttfautohint info to the version string' },
];
export function parseOptions(str) {
  const a = splitArgs(str); const v = {}; const rest = [];
  for (let i = 0; i < a.length; i++) {
    const t = a[i]; let m;
    const f = FIELDS.find((x) => t === '-' + x.k || t === '--' + x.long || t.startsWith('--' + x.long + '='));
    if (f) { v[f.k] = t.includes('=') ? t.slice(t.indexOf('=') + 1) : a[++i]; continue; }
    if ((m = /^-([lrGxDfw])(.+)$/.exec(t))) { v[m[1]] = m[2]; continue; }
    const g = FLAGS.find((x) => t === '-' + x.k || t === '--' + x.long); if (g) { v[g.k] = true; continue; }
    rest.push(/\s/.test(t) ? '"' + t + '"' : t);
  }
  return { v, rest: rest.join(' ') };
}
export function buildOptions(v, rest) {
  const out = []; for (const f of FIELDS) if (v[f.k] !== undefined && v[f.k] !== '' && String(v[f.k]) !== String(f.def)) out.push('--' + f.long + '=' + v[f.k]);
  for (const g of FLAGS) if (v[g.k]) out.push('--' + g.long);
  if (rest && rest.trim()) out.push(rest.trim()); return out.join(' ');
}

export async function ttfaVersion(exe) { const inv = invoke(); if (!inv) throw new Error('Only in the Ductus Windows app.'); return inv('ttfautohint_version', { exe: exe || null }); }
export async function ttfaRun(bytes, opts) {
  const inv = invoke(); if (!inv) throw new Error('Only in the Ductus Windows app.');
  // Glyphs-Parameter „TTFAutohint control instructions“ (Text, eine Anweisung je Zeile) → Steuerdatei für ttfautohint (-m)
  const c = (app.font.project.customParams || []).find((x) => x && x.name === 'TTFAutohint control instructions' && !x.disabled); const control = c ? [].concat(c.value).join('\n') : null;
  const bp = (app.font.project.customParams || []).find((x) => x && x.name === 'TTFAutohint binary path' && !x.disabled); /* Glyphs-Parameter: eigenes ttfautohint */
  const out = await inv('ttfautohint_run', { exe: (app.settings.ttfa || {}).exe || (bp ? String(bp.value) : null), args: splitArgs(opts || ''), font: Array.from(bytes), control });
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

// Nach dem Export: statische TrueType-Dateien (auch WOFF) hinten
export async function postExport(res, opts) { return sbixPostExport(ttTables(manualTT(await ttfaPost(res, opts), opts), opts), opts); }
// Glyphs-Parameter fpgm/prep Table Assembly, cvt Table in die TrueType-Dateien (nicht nach ttfautohint)
function ttTables(res, opts) {
  if (res.ttfAutohinted) return res;
  for (const f of res.files) { const isT = /\.ttf$/i.test(f.name); if (!isT) continue; try { const nb = applyTTTables(f.data, !!res.ttInstructed); if (nb !== f.data) { f.data = nb; const w = res.files.find((x) => x.name === f.name.replace(/\.ttf$/i, '.woff')); if (w) w.data = makeWOFF(nb); } } catch (e) { (res.warnings = res.warnings || []).push('TrueType tables: ' + e.message); } }
  return res;
}
// Eigene TrueType-Anweisungen (Path › Add TrueType Stem/Align), wenn ttfautohint nicht gelaufen ist
/* „Export TrueType Hints“ = 0 in der Schrift oder der (ersten) Instanz: keine TrueType-Anweisungen */
const ttOff = (opts) => [app.font.project.customParams, opts.instances && opts.instances[0] && opts.instances[0].customParams].some((l) => (l || []).some((c) => c && !c.disabled && c.name === 'Export TrueType Hints' && (c.value === false || !+c.value)));
function manualTT(res, opts) {
  if (ttOff(opts) || res.ttfAutohinted || opts.autohint === false || !(opts.ttf || opts.woff || opts.variable)) return res; /* auch Variable Fonts (wie Glyphs: Hints aus dem Hint-Master, Punkte über die Reihenfolge) */
  if (!app.font.glyphs.some((g) => Object.values(g.layers).some((L) => L.ttProgram || (L.hints || []).some((h) => h.tt)))) return res;
  const master = app.font.hintMaster(); /* Glyphs: Hints aus dem ersten Master bzw. „Get Hints From Master“, per Punktreihenfolge auf jede Instanz übertragen */
  let ttfs = res.files.filter((f) => /\.ttf$/i.test(f.name)); if (opts.woff && !opts.ttf) ttfs = exportFonts({ ...opts, woff: false, otf: false, ttf: true }).files;
  const done = new Map(); for (const f of ttfs) { const r = instructTTF(f.data, master); (res.warnings = res.warnings || []).push(...(r.warnings || [])); if (r.n) done.set(f.name.replace(/\.ttf$/i, ''), r.bytes); res.ttInstructed = (res.ttInstructed || 0) + r.n; }
  for (const f of res.files) { const h = done.get(f.name.replace(/\.(ttf|woff)$/i, '')); if (!h) continue; if (/\.ttf$/i.test(f.name)) f.data = h; else if (/\.woff$/i.test(f.name)) f.data = makeWOFF(h); }
  return res;
}
async function ttfaPost(res, opts) {
  const p = app.font.project; if (!p.ttfAutohint || ttOff(opts) || opts.autohint === false || opts.variable || !(opts.ttf || opts.woff)) return res;
  if (!ttfaAvailable()) { (res.warnings = res.warnings || []).push('TrueType autohinting needs the Ductus Windows app with ttfautohint installed; files were exported without it.'); return res; }
  let ttfs = res.files.filter((f) => /\.ttf$/i.test(f.name));
  if (opts.woff && !opts.ttf) { const r = exportFonts({ ...opts, woff: false, otf: false, ttf: true }); ttfs = r.files; }
  const hinted = new Map(); let n = 0;
  for (const f of ttfs) { try { hinted.set(f.name.replace(/\.ttf$/i, ''), await ttfaRun(f.data, p.ttfAutohintOptions || '')); n++; } catch (e) { (res.warnings = res.warnings || []).push('ttfautohint (' + f.name + '): ' + (e.message || e)); } }
  for (const f of res.files) { const base = f.name.replace(/\.(ttf|woff)$/i, ''); const h = hinted.get(base); if (!h) continue; if (/\.ttf$/i.test(f.name)) f.data = h; else if (/\.woff$/i.test(f.name)) f.data = makeWOFF(h); }
  res.ttfAutohinted = n; return res;
}

async function setupDlg() {
  const p = app.font.project; const st = app.settings.ttfa || {}; const { v, rest } = parseOptions(p.ttfAutohintOptions || ''); const avail = ttfaAvailable();
  const row = (f) => '<label>' + esc(f.lbl) + '</label><input id="ta_' + f.k + '"' + (f.num ? ' type="number"' : '') + ' value="' + esc(v[f.k] ?? f.def) + '">';
  const body = (avail ? '' : '<p class="ocHint" style="margin-top:0">TrueType autohinting runs the separate program ttfautohint and works in the Ductus Windows app. In the browser the settings are saved with the font only.</p>') +
    '<label class="ocChk"><input type="checkbox" id="taOn"' + (p.ttfAutohint ? ' checked' : '') + '> Autohint TrueType exports (TTF and webfonts) with ttfautohint</label>' +
    '<div class="ocGrid" style="margin-top:10px">' + FIELDS.map(row).join('') + '<span></span><div>' + FLAGS.map((g) => '<label class="ocChk"><input type="checkbox" id="ta_' + g.k + '"' + (v[g.k] ? ' checked' : '') + '> ' + esc(g.lbl) + '</label>').join('') + '</div>' +
    '<label>Other options</label><input id="taRest" value="' + esc(rest) + '" placeholder="for example --stem-width-mode=nnn">' +
    '<label>Program</label><div style="display:flex;gap:6px"><input id="taExe" style="flex:1" value="' + esc(st.exe || '') + '" placeholder="ttfautohint.exe next to Ductus, or in PATH"><button class="btn" id="taTest"' + (avail ? '' : ' disabled') + '>Test</button></div>' +
    '<span></span><div class="ocHint" id="taMsg" style="margin:0">ttfautohint is free software (GPL) from freetype.org. Ductus does not include it; install it separately.</div></div>';
  setTimeout(() => { const b = $('#taTest'); if (b) b.onclick = async () => { $('#taMsg').textContent = 'Testing …'; try { const ver = await ttfaVersion($('#taExe').value); $('#taMsg').textContent = 'Found: ' + (ver || 'ttfautohint'); } catch (e) { $('#taMsg').textContent = String(e.message || e); } }; }, 20);
  const r = await dialog('TrueType Autohint', body, [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const nv = {}; for (const f of FIELDS) nv[f.k] = $('#ta_' + f.k).value.trim(); for (const g of FLAGS) nv[g.k] = $('#ta_' + g.k).checked;
  const optStr = buildOptions(nv, $('#taRest').value); const on = $('#taOn').checked;
  app.settings.ttfa = { ...st, exe: $('#taExe').value.trim() }; saveSettings();
  editFont('TrueType Autohint', (f) => { if (on) f.project.ttfAutohint = true; else delete f.project.ttfAutohint; if (optStr) f.project.ttfAutohintOptions = optStr; else delete f.project.ttfAutohintOptions; });
  toast(on ? 'TrueType exports will be autohinted' + (avail ? '.' : ' in the Windows app.') : 'TrueType autohinting is off.', 'ok', 3000);
}

export function registerTTFA() {
  cmd('ttfAutohint', 'Window', 'TrueType Autohint…', '', setupDlg, { enabled: () => !!app.font, checked: () => !!(app.font && app.font.project.ttfAutohint), syn: 'ttfautohint truetype hinting instructions ttf' });
}
if (typeof window !== 'undefined') window.__ffTTA = { postExport };
