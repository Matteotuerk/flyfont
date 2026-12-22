// Ductus – Abschnitt „Attributes“ der Palette für Ebenen mit voller Farbe (Handbuch: Color Layers › Attributes).
// Steht fest unten in der Palette (main.js .palCtx). Zeigt Stroke und Fill der gewählten Pfade (ohne Auswahl: alle Pfade),
// „+“ neben der Überschrift ergänzt Gradient, Shadow und Inner Shadow. Format wie Glyphs-3-Dateien:
// attr.strokeWidth/strokePos/strokeColor, attr.fillColor, attr.gradient, attr.shadow / attr.shadowIn = { color, offsetX, offsetY, blur }.
import { app, editLayer, hooks } from './app.js';
import { glyphsRGBA } from './colorfont.js';
import { fullLayer, gradientRows } from './gradientui.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rgbaOf = (hex, a) => { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), Math.round(255 * a)]; };
function selIdx(L) { const out = new Set(); for (const k of app.sel) { const x = k.split(':'); if (x[0] === 'n' && L.paths[+x[1]]) out.add(+x[1]); } return out.size ? [...out] : L.paths.map((_, i) => i); }
function setAttr(label, fn) { const L = fullLayer(); if (!L) return; const idx = selIdx(L); editLayer(label, (L2) => { for (const i of idx) { const P = L2.paths[i]; if (!P) continue; P.attr = { ...(P.attr || {}) }; fn(P.attr, P); if (!Object.keys(P.attr).length) delete P.attr; } }); }

/* Farbfeld: Farbwahl + Deckkraft; rot durchgestrichen = ganz durchsichtig (Handbuch) */
function swatch(key, col, tip) {
  const c = glyphsRGBA(col) || { hex: '#000000', a: col ? 1 : 0 };
  return '<span class="atSw' + (c.a === 0 ? ' clear' : '') + '" title="' + esc(tip) + (c.a === 0 ? ' (transparent)' : '') + '"><input type="color" data-at="' + key + '" value="' + c.hex + '"></span><input class="atA" type="number" min="0" max="100" data-at="' + key + 'A" value="' + Math.round(c.a * 100) + '" title="Opacity %">';
}
function shadowRow(k, title, o) {
  return '<div class="atHead"><span>' + title + '</span><button class="atMinus" data-at="' + k + 'Del" title="Remove ' + title + '">−</button></div>' +
    '<div class="atRow">' + swatch(k + 'C', o.color || [0, 0, 0, 128], title + ' color') + '</div>' +
    '<div class="atGrid"><label>X</label><input data-at="' + k + 'X" value="' + esc(o.offsetX ?? 4) + '"><label>Y</label><input data-at="' + k + 'Y" value="' + esc(o.offsetY ?? 4) + '"><label>Blur</label><input data-at="' + k + 'B" value="' + esc(o.blur ?? 4) + '"></div>';
}
function attributesPalette(pal) {
  const L = fullLayer(); if (!L || !(L.paths || []).length) return '';
  const idx = selIdx(L); const P = L.paths[idx[0]]; const at = (P && P.attr) || {};
  const sw = +at.strokeWidth > 0 ? at.strokeWidth : ''; const pos = at.strokePos === undefined ? 0.5 : +at.strokePos;
  const seg = (v, l, tip) => '<button class="stkSeg' + (sw !== '' && Math.abs(pos - v) < 1e-6 ? ' on' : '') + '" data-at="spos" data-v="' + v + '" title="' + tip + '">' + l + '</button>';
  let h = '<button class="atPlus" data-at="plus" title="More attributes: Gradient, Shadow, Inner Shadow, Pattern Image">+</button>';
  h += '<div class="atHead"><span>Stroke</span><input class="atW" data-at="sw" value="' + sw + '" placeholder="0" title="Stroke width in units (empty = 0)"><button class="atMinus" data-at="sDel" title="Remove the stroke">−</button></div>' +
    '<div class="atRow"><div class="stkSegs">' + seg(1, '◧', 'Inside / left of the path') + seg(0.5, '▣', 'Centered on the path') + seg(0, '◨', 'Outside / right of the path') + '</div>' + swatch('sc', at.strokeColor || (sw !== '' ? [0, 0, 0, 255] : [0, 0, 0, 0]), 'Stroke color') + '</div>';
  if (at.gradient) h += '<div class="atHead"><span>Gradient</span><button class="atMinus" data-at="gDel" title="Remove the gradient (back to a fill color)">−</button></div>' + gradientRows(L);
  else h += '<div class="atHead"><span>Fill</span><button class="atMinus" data-at="fDel" title="Remove the fill (transparent)">−</button></div><div class="atRow">' + swatch('fc', at.fillColor || [0, 0, 0, 255], 'Fill color') + '</div>';
  if (at.patternImage) h += '<div class="atHead"><span>Pattern Image</span><button class="atMinus" data-at="piDel" title="Remove the pattern image">−</button></div><div class="atGrid"><label>Image</label><button class="pbtn" data-at="piPick" title="Choose another image">' + esc(at.patternImage.name || 'image') + '</button><label>Scale</label><input data-at="piS" value="' + esc(at.patternImage.scale ?? 1) + '" title="Size of one tile: 1 = 1 pixel per unit"></div>';
  if (at.shadow) h += shadowRow('sh', 'Shadow', at.shadow);
  if (at.shadowIn) h += shadowRow('si', 'Inner Shadow', at.shadowIn);
  h += '<div class="muted" style="font-size:11px;margin:4px 0">' + (app.sel.size ? idx.length + ' selected path(s)' : 'All ' + idx.length + ' path(s)') + '. Shadows and pattern images show in the preview and in Glyph as Image (PNG, PDF), not in SVG.</div>';
  return pal('attributes', 'Attributes', h);
}
function onEvent(e) {
  const el = e.target.closest('[data-at]'); if (!el || !el.closest('[data-pal="attributes"]')) return; const k = el.dataset.at; const box = el.closest('.palB');
  const col = (key) => rgbaOf(box.querySelector('[data-at="' + key + '"]').value, Math.max(0, Math.min(100, +box.querySelector('[data-at="' + key + 'A"]').value || 0)) / 100);
  if (e.type === 'click') {
    if (k === 'plus') { const r = el.getBoundingClientRect(); const L = fullLayer(); const P = L && L.paths[selIdx(L)[0]]; const at = (P && P.attr) || {};
      const items = [{ label: 'Gradient', disabled: !!at.gradient, run: () => setAttr('Add Gradient', (a) => { a.gradient = { colors: [[a.fillColor || [0, 0, 0, 255], 0], [[255, 255, 255, 255], 1]], start: [0, 0.5], end: [1, 0.5] }; }) },
        { label: 'Shadow', disabled: !!at.shadow, run: () => setAttr('Add Shadow', (a) => { a.shadow = { color: [0, 0, 0, 128], offsetX: '4', offsetY: '4', blur: '4' }; }) },
        { label: 'Pattern Image', disabled: !!at.patternImage, run: () => pickPattern() },
        { label: 'Inner Shadow', disabled: !!at.shadowIn, run: () => setAttr('Add Inner Shadow', (a) => { a.shadowIn = { color: [0, 0, 0, 128], offsetX: '4', offsetY: '4', blur: '4' }; }) }];
      window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'attributes', items, x: r.left, y: r.bottom + 2 } })); return; }
    if (k === 'spos') { const v = +el.dataset.v; return setAttr('Stroke Position', (a) => { if (+a.strokeWidth > 0) a.strokePos = v; }); }
    if (k === 'sDel') return setAttr('Remove Stroke', (a) => { delete a.strokeWidth; delete a.strokeHeight; delete a.strokePos; a.strokeColor = [0, 0, 0, 0]; });
    if (k === 'fDel') return setAttr('Remove Fill', (a) => { a.fillColor = [0, 0, 0, 0]; });
    if (k === 'gDel') return setAttr('Remove Gradient', (a) => { const g = a.gradient; if (g && g.colors && g.colors[0]) a.fillColor = g.colors[0][0]; delete a.gradient; });
    if (k === 'piDel') return setAttr('Remove Pattern Image', (a) => { delete a.patternImage; });
    if (k === 'piPick') return pickPattern();
    if (k === 'shDel') return setAttr('Remove Shadow', (a) => { delete a.shadow; });
    if (k === 'siDel') return setAttr('Remove Inner Shadow', (a) => { delete a.shadowIn; });
    return;
  }
  if (e.type !== 'change') return; const v = el.value.trim();
  if (k === 'sw') { const w = +v; return setAttr('Stroke Width', (a) => { if (v === '' || !(w > 0)) { delete a.strokeWidth; delete a.strokeHeight; return; } a.strokeWidth = w; const sc = glyphsRGBA(a.strokeColor); if (!sc || sc.a === 0) a.strokeColor = [0, 0, 0, 255]; }); }
  if (k === 'sc' || k === 'scA') { const c = col('sc'); return setAttr('Stroke Color', (a) => { a.strokeColor = c; }); }
  if (k === 'fc' || k === 'fcA') { const c = col('fc'); return setAttr('Fill Color', (a) => { a.fillColor = c; delete a.gradient; }); }
  if (k === 'piS') { const x = +v; if (!(x > 0)) return; return setAttr('Pattern Scale', (a) => { if (a.patternImage) a.patternImage = { ...a.patternImage, scale: String(x) }; }); }
  const m = /^(sh|si)(C|CA|X|Y|B)$/.exec(k); if (m) { const key = m[1] === 'sh' ? 'shadow' : 'shadowIn'; const c = m[2][0] === 'C' ? col(m[1] + 'C') : null;
    return setAttr('Shadow', (a) => { if (!a[key]) return; const o = { ...a[key] }; if (c) o.color = c; else if (v !== '' && !isNaN(+v)) o[{ X: 'offsetX', Y: 'offsetY', B: 'blur' }[m[2]]] = String(+v); a[key] = o; }); }
}
/* Handbuch: Pattern Image füllt die Form mit einem gekachelten Bild (nur für PNG/PDF über Glyph as Image, nicht SVG) */
function pickPattern() { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/gif,image/webp';
  inp.onchange = () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => setAttr('Pattern Image', (a) => { a.patternImage = { image: r.result, name: f.name, scale: (a.patternImage && a.patternImage.scale) || '1' }; }); r.readAsDataURL(f); }; inp.click(); }
let init = false;
export function registerAttributes() {
  hooks.palettes.push(attributesPalette);
  if (!init) { init = true; const sb = document.getElementById('sidebar'); if (sb) { sb.addEventListener('click', onEvent); sb.addEventListener('change', onEvent); } }
}
