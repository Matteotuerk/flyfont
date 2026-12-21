// Ductus – Edit › Compare Fonts… (Arbeitsweise wie im Glyphs-Handbuch, eigene Umsetzung):
// die offene Schrift mit einer zweiten Datei (.glyphs, OTF, TTF) vergleichen, je ein Master links und rechts.
// Liste der Glyphen mit Unterschied (nur hier / nur dort / Umriss / Breite / Komponenten / Anker), Vorschau beider Seiten,
// „Use Right“ übernimmt die Fassung der anderen Datei in den linken Master (rückgängig machbar).
import { app, cmd, cmdById, editFont, toast, changed } from './app.js';
import { dialog } from './main.js';
import { loadFontFromText } from './io.js';
import { fontFromOpenType } from './importer.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = (v) => Math.round(+v * 10) / 10;
const sigPaths = (L) => JSON.stringify((L.paths || []).map((P) => [!!P.closed, P.pts.map((q) => [q.a, q.l, q.r].map((p) => [R(p[0]), R(p[1])]))]));
const sigComps = (L) => JSON.stringify((L.components || []).map((c) => [c.ref, R(c.x || 0), R(c.y || 0), R(c.sx ?? 1), R(c.sy ?? 1), R(c.angle || 0)]));
const sigAnch = (L) => JSON.stringify((L.anchors || []).map((a) => [a.name, R(a.x), R(a.y)]).sort());
// Unterschiede zwischen Font A (Master ma) und Font B (Master mb)
export function compareFonts(A, ma, B, mb) {
  const out = []; const names = new Set([...A.glyphs.map((g) => g.name), ...B.glyphs.map((g) => g.name)]);
  for (const n of names) {
    const ga = A.glyph(n), gb = B.glyph(n);
    if (!ga) { out.push({ name: n, kinds: ['only in other'] }); continue; } if (!gb) { out.push({ name: n, kinds: ['only here'] }); continue; }
    const La = ga.layers[ma], Lb = gb.layers[mb]; if (!La || !Lb) continue; const kinds = [];
    if (sigPaths(La) !== sigPaths(Lb)) kinds.push('outline'); if (R(La.width) !== R(Lb.width)) kinds.push('width');
    if (sigComps(La) !== sigComps(Lb)) kinds.push('components'); if (sigAnch(La) !== sigAnch(Lb)) kinds.push('anchors');
    if ((ga.unicode ?? null) !== (gb.unicode ?? null)) kinds.push('unicode');
    if (kinds.length) out.push({ name: n, kinds });
  }
  return out.sort((x, y) => (A.glyphs.findIndex((g) => g.name === x.name) + 1 || 1e9) - (A.glyphs.findIndex((g) => g.name === y.name) + 1 || 1e9));
}
function svgOf(F, n, m, h = 64) {
  const g = F.glyph(n); if (!g || !g.layers[m]) return '<span class="cfNone">–</span>';
  const P = F.project; const asc = +P.ascender || 800, desc = +P.descender || -200; const w = Math.max(1, +g.layers[m].width || 500); let d = '';
  try { for (const Q of F.flatPaths(n, m)) { const k = Q.pts.length; if (!k) continue; d += 'M' + Q.pts[0].a[0] + ' ' + -Q.pts[0].a[1]; for (let i = 0; i < (Q.closed !== false ? k : k - 1); i++) { const a = Q.pts[i], b = Q.pts[(i + 1) % k]; d += 'C' + a.r[0] + ' ' + -a.r[1] + ' ' + b.l[0] + ' ' + -b.l[1] + ' ' + b.a[0] + ' ' + -b.a[1]; } if (Q.closed !== false) d += 'Z'; } } catch (e) { /* */ }
  return '<svg height="' + h + '" width="' + Math.round(h * w / (asc - desc)) + '" viewBox="0 ' + -asc + ' ' + w + ' ' + (asc - desc) + '"><rect x="0" y="' + -asc + '" width="' + w + '" height="' + (asc - desc) + '" fill="#f7f9fd"/><path d="' + d + '" fill="#1d2430"/></svg>';
}
// rechte Fassung in den linken Master übernehmen
export function useRight(A, ma, B, mb, names) {
  editFont('Use Right (Compare Fonts)', (F) => {
    for (const n of names) { const gb = B.glyph(n); if (!gb || !gb.layers[mb]) continue; let ga = F.glyph(n); if (!ga) { ga = F.addGlyph(n); if (gb.unicode != null) ga.unicode = gb.unicode; for (const m of F.masters) if (!ga.layers[m]) ga.layers[m] = { width: gb.layers[mb].width, paths: [], components: [], anchors: [] }; }
      const L = JSON.parse(JSON.stringify(gb.layers[mb])); delete L.meta; delete L.keys; ga.layers[ma] = Object.assign(ga.layers[ma] || {}, { paths: L.paths || [], components: L.components || [], anchors: L.anchors || [], width: L.width }); }
  });
  changed('font');
}
async function pickFile() {
  return new Promise((res) => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.glyphs,.otf,.ttf,.woff'; inp.onchange = () => res(inp.files[0] || null); inp.click(); });
}
export async function loadOther(file) {
  if (/\.glyphs$/i.test(file.name)) return loadFontFromText(await file.text(), file.name);
  return fontFromOpenType(new Uint8Array(await file.arrayBuffer()), file.name);
}
export async function openCompare(otherFont, label) {
  if (!app.font) return; let B = otherFont; let name = label || '';
  if (!B) { const f = await pickFile(); if (!f) return; try { B = await loadOther(f); name = f.name; } catch (e) { toast('Could not read “' + f.name + '”: ' + e.message, 'err'); return; } }
  const A = app.font; let ma = app.master, mb = B.masters.includes(app.master) ? app.master : B.masters[0]; let only = 'all';
  const body = () => {
    const diff = compareFonts(A, ma, B, mb).filter((d) => only === 'all' || d.kinds.includes(only)); const kinds = ['all', 'outline', 'width', 'components', 'anchors', 'unicode', 'only here', 'only in other'];
    return '<div class="cfHead"><label>This font <select id="cfA">' + A.masters.map((m) => '<option' + (m === ma ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></label>' +
      '<label>' + esc(name || 'Other') + ' <select id="cfB">' + B.masters.map((m) => '<option' + (m === mb ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></label>' +
      '<label>Show <select id="cfK">' + kinds.map((k) => '<option' + (k === only ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label></div>' +
      '<p class="dlgHint">' + (diff.length ? diff.length + ' glyph(s) differ.' : 'No differences.') + ' “Use Right” copies the right-hand drawing into the master “' + esc(ma) + '” of this font (undo with Ctrl+Z).</p>' +
      '<div class="cfList">' + diff.slice(0, 300).map((d) => '<div class="cfRow"><span class="cfName" title="' + esc(d.name) + '">' + esc(d.name) + '</span><span class="cfKinds">' + d.kinds.map(esc).join(', ') + '</span>' + svgOf(A, d.name, ma) + svgOf(B, d.name, mb) +
        (B.glyph(d.name) ? '<button class="pbtn" type="button" data-cfuse="' + esc(d.name) + '">Use Right</button>' : '<span></span>') + '</div>').join('') + (diff.length > 300 ? '<p class="dlgHint">… and ' + (diff.length - 300) + ' more</p>' : '') + '</div>' +
      (diff.some((d) => B.glyph(d.name)) ? '<button class="pbtn" type="button" data-cfall>Use Right for all shown</button>' : '');
  };
  const rerender = () => { const el = document.getElementById('dlgBody'); if (el) el.innerHTML = body(); };
  const onChange = (e) => { if (e.target.id === 'cfA') ma = e.target.value; else if (e.target.id === 'cfB') mb = e.target.value; else if (e.target.id === 'cfK') only = e.target.value; else return; rerender(); };
  const onClick = (e) => { const u = e.target.closest('[data-cfuse]'); if (u) { useRight(A, ma, B, mb, [u.dataset.cfuse]); rerender(); return; }
    if (e.target.closest('[data-cfall]')) { const ns = compareFonts(A, ma, B, mb).filter((d) => (only === 'all' || d.kinds.includes(only)) && B.glyph(d.name)).map((d) => d.name); useRight(A, ma, B, mb, ns); toast(ns.length + ' glyph(s) taken over from the right.', 'ok'); rerender(); } };
  const pr = dialog('Compare Fonts', body(), [{ label: 'Close', primary: true, value: null }]);
  const db = document.getElementById('dlgBody'); db.addEventListener('change', onChange); db.addEventListener('click', onClick); document.getElementById('dialog').classList.add('cfWide');
  await pr; db.removeEventListener('change', onChange); db.removeEventListener('click', onClick); document.getElementById('dialog').classList.remove('cfWide');
}
export function initCompareFonts() {
  window.__ffCF = { compareFonts, useRight, openCompare, loadText: (t, n) => loadFontFromText(t, n) };
  const c = cmdById.get('compareFonts'); const run = () => openCompare();
  if (c) { c.run = run; c.enabled = () => !!app.font; delete c.todo; delete c.disabledMsg; } else cmd('compareFonts', 'Edit', 'Compare Fonts…', '', run);
  const c2 = cmdById.get('compareFonts'); if (c2) c2.syn = 'compare fonts diff other file master use right left';
}
