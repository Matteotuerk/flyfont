// Ductus – Icon-Fonts: SVG-Dateien als Glyphen importieren (Größe, Position, PUA-Code, Ligatur-Name zum Eintippen)
// und ein Icon-Webfont-Paket ausgeben (WOFF + CSS + HTML-Übersicht). Eigene Ergänzung, Ablauf wie in Glyphs:
// Icons als Ligaturen benennen (h_e_a_r_t → „heart“ tippen ergibt das Icon) und Codes aus dem Private Use Area.
import { app, editFont, cmd, toast, saveSettings } from './app.js';
import { svgOutlines, placeOutlines } from './importer.js';
import { exportFonts, download } from './io.js';
import { dialog } from './main.js';
import { glyphInfo } from '../engine/fontbuilder.js';
import { TPL, guessMasters } from './sfsymbol.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const PUA0 = 0xe000, PUA1 = 0xf8ff;
const isPUA = (u) => u != null && u >= PUA0 && u <= PUA1;
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const PUNCT = { '-': 'hyphen', '_': 'underscore', '.': 'period', ' ': 'space' };

// Dateiname → Wort (klein, nur a–z, 0–9, -, _)
export const wordOf = (file) => file.replace(/\.[^.]+$/, '').trim().toLowerCase().replace(/[\s]+/g, '-').replace(/[^a-z0-9\-_]/g, '');
// Wort → Ligatur-Name: jedes Zeichen ein Glyphenname, mit _ verbunden (heart → h_e_a_r_t)
export function ligatureName(word) {
  const parts = [...word].map((c) => (/[a-z]/.test(c) ? c : /[0-9]/.test(c) ? DIGITS[+c] : PUNCT[c] || null)).filter(Boolean);
  return parts.length > 1 ? { name: parts.join('_'), parts } : { name: parts[0] || 'icon', parts };
}
export function plainName(word, f) {
  let n = word.replace(/-/g, '_').replace(/[^A-Za-z0-9_.]/g, '') || 'icon'; if (/^[0-9_.]/.test(n)) n = 'icon_' + n;
  const g = f.glyph(n); const info = glyphInfo(n); if ((g && !isPUA(g.unicode)) || (!g && info && info.unicode != null)) n += '.icon';
  return n;
}
const metric = (k, m) => { const p = app.font.project; const M = (p.masters || []).find((x) => x.name === m) || {}; return M[k] != null && M[k] !== '' ? +M[k] : +p[k] || 0; };
function nextPUA(f, used) { let u = PUA0; const taken = new Set(f.glyphs.map((g) => g.unicode)); while ((taken.has(u) || used.has(u)) && u < PUA1) u++; used.add(u); return u; }

// Umrisse einpassen: Höhe auf h, unten auf y0 (oder vertikal um mid zentriert), links Vorbreite sb
export function fitIcon(paths, { height, bottom, sb, keepBox, box }) {
  let xs = [], ys = []; for (const P of paths) for (const q of P.pts) for (const k of ['a', 'l', 'r']) { xs.push(q[k][0]); ys.push(q[k][1]); }
  if (!xs.length) return { paths, width: 2 * sb };
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (keepBox && box) { x0 = 0; y0 = 0; x1 = box.w; y1 = box.h; } // Zeichenfläche des SVG (viewBox) statt Umriss-Rahmen
  const s = height / Math.max(1e-9, y1 - y0);
  const f = (p) => [Math.round((p[0] - x0) * s + sb), Math.round((p[1] - y0) * s + bottom)];
  const out = paths.map((P) => ({ closed: P.closed, pts: P.pts.map((q) => ({ a: f(q.a), l: f(q.l), r: f(q.r), smooth: q.smooth })) }));
  return { paths: out, width: Math.round((x1 - x0) * s + 2 * sb) };
}

async function importIconsDlg(files) {
  if (!app.font) return toast('Open or create a font first.', 'warn');
  if (!files) { files = await new Promise((res) => { const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.svg'; inp.onchange = () => res([...inp.files]); inp.click(); }); }
  files = (files || []).filter((x) => /\.svg$/i.test(x.name)); if (!files.length) return;
  const m0 = app.font.masters[0];
  const st = Object.assign({ naming: 'liga', height: metric('capHeight', m0) || 700, align: 'base', sb: 50, box: false }, app.settings.iconImport || {});
  const body = '<div class="ocGrid"><label>Files</label><div style="font-size:12px">' + files.length + ' SVG file(s): ' + esc(files.slice(0, 4).map((x) => x.name).join(', ')) + (files.length > 4 ? ' …' : '') + '</div>' +
    '<label>Glyph names</label><select id="icN"><option value="liga"' + (st.naming === 'liga' ? ' selected' : '') + '>Ligature – typing the file name shows the icon (h_e_a_r_t)</option><option value="plain"' + (st.naming === 'plain' ? ' selected' : '') + '>File name only (heart)</option></select>' +
    '<label>Height</label><input id="icH" type="number" value="' + st.height + '">' +
    '<label>Position</label><select id="icA"><option value="base"' + (st.align === 'base' ? ' selected' : '') + '>On the baseline</option><option value="center"' + (st.align === 'center' ? ' selected' : '') + '>Centered on the x-height</option><option value="desc"' + (st.align === 'desc' ? ' selected' : '') + '>From descender</option></select>' +
    '<label>Sidebearings</label><input id="icS" type="number" value="' + st.sb + '">' +
    '<span></span><label class="ocChk"><input type="checkbox" id="icB"' + (st.box ? ' checked' : '') + '> Use the SVG canvas (viewBox) as the icon box</label></div>' +
    '<p class="ocHint">Each file becomes a glyph in all masters with its own code from the Private Use Area (E000 and up). Existing icons with the same name are replaced.</p>';
  const r = await dialog('Import Icons', body, [{ label: 'Cancel' }, { label: 'Import', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const o = { naming: $('#icN').value, height: +$('#icH').value || 700, align: $('#icA').value, sb: +$('#icS').value || 0, box: $('#icB').checked }; app.settings.iconImport = o; saveSettings();
  return importIcons(await Promise.all(files.map(async (x) => ({ name: x.name, text: await x.text() }))), o);
}

// Kern (auch für Tests): items = [{name, text}]
export function importIcons(items, o) {
  const done = [], bad = [], missing = new Set(); const used = new Set();
  editFont('Import Icons', (f) => {
    for (const it of items) {
      let res; try { res = svgOutlines(it.text); } catch (e) { bad.push(it.name); continue; }
      if (!res.paths.length) { bad.push(it.name); continue; }
      const tmp = { paths: [] }; placeOutlines(res, tmp); // y nach oben, Grundlinie
      const word = wordOf(it.name); let name;
      if (o.naming === 'liga' && ligatureName(word).parts.length > 1) { const l = ligatureName(word); name = l.name; for (const p of l.parts) if (!f.glyph(p)) missing.add(p); } else name = plainName(word, f);
      let g = f.glyph(name); if (!g) { g = f.addGlyph(name); g.unicode = null; }
      if (!isPUA(g.unicode)) g.unicode = nextPUA(f, used);
      for (const m of f.masters) {
        const bottom = o.align === 'center' ? Math.round(metric('xHeight', m) / 2 - o.height / 2) : o.align === 'desc' ? metric('descender', m) : 0;
        const fit = fitIcon(tmp.paths, { height: o.height, bottom, sb: o.sb, keepBox: o.box, box: res.box });
        const L = f.layer(name, m) || (g.layers[m] = { width: 0, paths: [], components: [], anchors: [] });
        L.paths = fit.paths.map((P) => ({ closed: P.closed, pts: P.pts.map((q) => ({ a: q.a.slice(), l: q.l.slice(), r: q.r.slice(), smooth: q.smooth })) })); L.components = []; L.width = fit.width;
        if (g.keys) { delete g.keys.lsb; delete g.keys.rsb; }
      }
      f.reindex && f.reindex();
      done.push(name);
    }
  });
  app.sel && app.sel.clear(); app.fontSel = new Set(done);
  toast(done.length + ' icon(s) imported' + (bad.length ? '; no outlines in ' + bad.join(', ') : '') + (missing.size ? '. For typing the names, these glyphs are still missing: ' + [...missing].join(' ') : '') + '.', bad.length || missing.size ? 'warn' : 'ok', 6000);
  return done;
}

// ---- Icon-Webfont: WOFF + CSS + HTML-Übersicht ----
export function iconList(f) {
  return f.glyphs.filter((g) => isPUA(g.unicode) && g.export !== false).map((g) => { const parts = g.name.split('.')[0].split('_'); const back = Object.fromEntries([...DIGITS.map((d, i) => [d, String(i)]), ...Object.entries(PUNCT).map(([c, n]) => [n, c])]);
    const word = parts.length > 1 && parts.every((p) => /^[a-z]$/.test(p) || back[p] != null) ? parts.map((p) => back[p] ?? p).join('') : null;
    const cls = (word || g.name.split('.')[0]).toLowerCase().replace(/[^a-z0-9\-_]/g, '-');
    return { name: g.name, unicode: g.unicode, word, cls }; });
}
export function iconSheet() {
  const f = app.font; const icons = iconList(f); if (!icons.length) { toast('No icons yet: icons are glyphs with a code from the Private Use Area (E000–F8FF). Use File › Import › Icons (SVG)… first.', 'warn', 6000); return null; }
  const r = exportFonts({ woff: true, instances: [] }); const w = r.files.find((x) => /\.woff$/.test(x.name)); if (!w) { toast('Export failed.', 'err'); return null; }
  const fam = (f.project.familyName || 'Icons').replace(/[^\w\-]+/g, ''); const pre = fam.toLowerCase();
  const hex = (u) => u.toString(16).toUpperCase();
  const css = '/* ' + fam + ' icon font – generated by Ductus */\n@font-face { font-family: "' + fam + '"; src: url("' + w.name + '") format("woff"); font-display: block; }\n' +
    '.' + pre + ' { font-family: "' + fam + '"; font-style: normal; font-weight: normal; line-height: 1; display: inline-block; font-feature-settings: "liga"; -webkit-font-smoothing: antialiased; }\n' +
    icons.map((i) => '.' + pre + '-' + i.cls + '::before { content: "\\' + hex(i.unicode) + '"; }').join('\n') + '\n';
  let b64 = ''; { const u8 = w.data instanceof Uint8Array ? w.data : new Uint8Array(w.data); for (let k = 0; k < u8.length; k += 0x8000) b64 += String.fromCharCode.apply(null, u8.subarray(k, k + 0x8000)); b64 = btoa(b64); }
  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' + esc(fam) + ' icons</title><style>' + css.replace('url("' + w.name + '")', 'url(data:font/woff;base64,' + b64 + ')') +
    'body{font:14px system-ui,sans-serif;color:#1d2a44;background:#f6f9fe;margin:32px}h1{font-weight:600;font-size:20px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}.c{background:#fff;border:1px solid #dbe5f5;border-radius:8px;padding:14px;text-align:center}.c .' + pre + '{font-size:44px;margin:6px 0 10px}.n{font-weight:600;word-break:break-all}.k{color:#5b6b88;font-size:12px;margin-top:3px}code{background:#eaf1fc;padding:1px 4px;border-radius:3px}</style></head><body>' +
    '<h1>' + esc(fam) + ' · ' + icons.length + ' icons</h1><p>Use <code>&lt;i class="' + pre + ' ' + pre + '-NAME"&gt;&lt;/i&gt;</code> with ' + esc(fam) + '.css' + (icons.some((i) => i.word) ? ', or type the word inside <code>&lt;span class="' + pre + '"&gt;</code> (ligatures)' : '') + '.</p><div class="grid">' +
    icons.map((i) => '<div class="c"><div class="' + pre + ' ' + pre + '-' + i.cls + '"></div><div class="n">' + esc(i.word || i.name) + '</div><div class="k">U+' + hex(i.unicode) + ' · .' + pre + '-' + esc(i.cls) + '</div></div>').join('') + '</div></body></html>';
  return { files: [{ name: w.name, data: w.data }, { name: fam + '.css', data: css }, { name: fam + '-icons.html', data: html }], icons };
}
function exportIconSheet() {
  const s = iconSheet(); if (!s) return;
  for (const x of s.files) download(x.name, x.data, /\.css$/.test(x.name) ? 'text/css' : /\.html$/.test(x.name) ? 'text/html' : 'font/woff');
  toast('Icon webfont: ' + s.files.map((x) => x.name).join(', ') + ' (' + s.icons.length + ' icons).', 'ok', 5000);
}

// ---- Symbol-Vorlage importieren (Gegenstück zu File › Export Symbol Template): Gruppen Ultralight-S/Regular-S/Black-S → Master ----
const SYM_W = ['Ultralight', 'Regular', 'Black'];
export function importSymbolText(text, name, map) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'); if (doc.querySelector('parsererror')) throw new Error('No valid SVG found.');
  const num = (id, k, def) => { const e = doc.getElementById(id); const v = e ? parseFloat(e.getAttribute(k)) : NaN; return isFinite(v) ? v : def; };
  const base = num('Baseline-S', 'y1', TPL.base), cap = num('Capline-S', 'y1', TPL.cap); const root = doc.documentElement; const W0 = root.getAttribute('width') || TPL.w, H0 = root.getAttribute('height') || TPL.h;
  const f = app.font; const done = [];
  const order = SYM_W.filter((w) => w !== 'Regular').concat(['Regular']); // gleicher Master für mehrere Gewichte: Regular gewinnt
  const res = [];
  for (const w of order) { const grp = doc.getElementById(w + '-S'); const mname = map[w]; if (!grp || !mname) continue; const m = f.project.masters.find((x) => x.name === mname); if (!m) continue;
    const out = svgOutlines('<svg xmlns="http://www.w3.org/2000/svg" width="' + W0 + '" height="' + H0 + '">' + new XMLSerializer().serializeToString(grp) + '</svg>');
    const capH = +(m.capHeight ?? f.project.capHeight) || 700; const sc = (base - cap) / capH; if (!(sc > 0)) continue;
    let lm = num('left-margin-' + w + '-S', 'x1', NaN), rm = num('right-margin-' + w + '-S', 'x1', NaN);
    if (!isFinite(lm) || !isFinite(rm)) { let x0 = Infinity, x1 = -Infinity; for (const P of out.paths) for (const q of P.pts) { x0 = Math.min(x0, q.a[0]); x1 = Math.max(x1, q.a[0]); } const pad = 50 * sc; lm = x0 - pad; rm = x1 + pad; }
    const tf = (p) => [Math.round(((p[0] - lm) / sc) * 100) / 100, Math.round(((base - p[1]) / sc) * 100) / 100];
    const paths = out.paths.map((P) => ({ closed: P.closed !== false, pts: P.pts.map((q) => ({ a: tf(q.a), l: tf(q.l || q.a), r: tf(q.r || q.a), smooth: !!q.smooth })) })); // Spiegeln an y dreht die Richtung schon richtig herum
    res.push({ master: mname, paths, width: Math.round((rm - lm) / sc) }); done.push(w);
  }
  if (!res.length) throw new Error('No symbol groups (Ultralight-S, Regular-S, Black-S) found in this file.');
  editFont('Import Symbol Template', (F) => { const g = F.glyph(name) || F.addGlyph(name); for (const r of res) { const L = g.layers[r.master]; if (!L) continue; L.paths = r.paths; L.components = []; L.width = r.width; } });
  return done;
}
async function importSymbolDlg() {
  if (!app.font) return toast('Open or create a font first.', 'warn');
  const file = await new Promise((res) => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.svg'; inp.onchange = () => res(inp.files[0] || null); inp.click(); }); if (!file) return;
  const ms = app.font.project.masters; const g = guessMasters(); const nm0 = file.name.replace(/\.svg$/i, '').replace(/[^A-Za-z0-9._-]+/g, '') || 'symbol';
  const sel = (w) => '<label>' + w + '</label><select data-sfi="' + w + '"><option value="">– not imported –</option>' + ms.map((m) => '<option' + (m.name === g[w] ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') + '</select>';
  const r = await dialog('Import Symbol Template', '<div class="ocGrid"><label>Glyph name</label><input id="sfiN" value="' + esc(nm0) + '">' + SYM_W.map(sel).join('') + '</div><p class="ocHint">Reads the size S symbols of a symbol template (Ultralight, Regular, Black) into the chosen masters. The template’s cap line is scaled to each master’s cap height; the margins become the sidebearings.</p>', [{ label: 'Cancel' }, { label: 'Import', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const map = {}; for (const w of SYM_W) map[w] = $('[data-sfi="' + w + '"]').value; const name = $('#sfiN').value.trim() || nm0;
  try { const done = importSymbolText(await file.text(), name, map); toast('Imported ' + done.join(', ') + ' into “' + name + '”.', 'ok'); } catch (e) { toast(e.message, 'warn', 4000); }
}
export function registerIcons() {
  cmd('importSymbolTemplate', 'File', 'Symbol Template (SVG)…', '', () => importSymbolDlg(), { enabled: () => !!app.font, syn: 'sf symbol svg template import ultralight regular black' });
  cmd('importIcons', 'File', 'Icons (SVG)…', '', () => importIconsDlg(), { enabled: () => !!app.font, syn: 'icon font svg import private use area pua ligature' });
  cmd('exportIconSheet', 'File', 'Export Icon Webfont…', '', exportIconSheet, { enabled: () => !!app.font, syn: 'icon font webfont css html cheat sheet woff' });
}
