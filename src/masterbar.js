// Glyphs 4: Master-Symbole oben in der Werkzeugleiste (Klick wechselt den Master, Strg+1…9), auch in der Übersicht;
// 25 vordefinierte „n“-Symbole (5 Stärken × 5 Breiten) oder eine Glyphe der Schrift (Parameter „Master Icon Glyph Name“)
import { app, onChange, curTab, activeGlyphName, layerStruct } from './app.js';
import { masterIconHTML } from './mastericon.js';
import { setMaster } from './main.js';
import { fiHooks, fiRender } from './fontinfo.js';
import { changed } from './app.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const ICON_WEIGHTS = ['Light', 'SemiLight', 'Regular', 'SemiBold', 'Bold'];
export const ICON_WIDTHS = ['Condensed', 'SemiCondensed', '', 'SemiExtended', 'Extended'];
export const iconNameOf = (wi, di) => { const w = ICON_WEIGHTS[wi], d = ICON_WIDTHS[di]; if (!d) return w; return w === 'Regular' ? d : w + '_' + d; };
export function parseIconName(n) { const s = String(n || 'Regular'); const [a, b] = s.split('_'); let wi = ICON_WEIGHTS.indexOf(a), di = ICON_WIDTHS.indexOf(b || ''); if (wi < 0) { wi = 2; di = Math.max(0, ICON_WIDTHS.indexOf(a)); if (ICON_WIDTHS.indexOf(a) < 0) di = 2; } if (di < 0) di = 2; return [wi, di]; }
/* Standard-Symbol, wenn keins gesetzt ist: aus dem Master-Namen erraten (wie Glyphs’ defaultIconName) */
export function defaultIconName(m) { const s = String(m && m.name || ''); const has = (re) => re.test(s);
  const wi = has(/semi\s*bold|demi/i) ? 3 : has(/bold|black|heavy|extra\s*bold/i) ? 4 : has(/semi\s*light/i) ? 1 : has(/light|thin|hairline/i) ? 0 : 2;
  const di = has(/semi\s*cond/i) ? 1 : has(/cond|narrow|compressed/i) ? 0 : has(/semi\s*(ext|exp|wide)/i) ? 3 : has(/ext|exp|wide/i) ? 4 : 2; return iconNameOf(wi, di); }
/* „n“ als SVG: Stammdicke nach Stärke, Breite nach Breite */
export function nIconSVG(name, h = 16) {
  const [wi, di] = parseIconName(name); const W = [40, 50, 60, 72, 84][di]; const st = Math.min([7, 11, 16, 22, 28][wi], [7, 10, 13.5, 17, 20.5][wi] * W / 52); const top = 34, base = 100, r = 24; /* „n“: zwei Stämme + Bogen; Stärke = Stammdicke, Breite = Abstand */
  const x0 = 4, x1 = 4 + W; const ax0 = x0 + st / 2, ax1 = x1 - st / 2; const cy = top + st * 0.42 + r;
  const svgW = W + 8; return '<svg class="mIcon nIcon" viewBox="0 ' + (top - 4) + ' ' + svgW + ' ' + (base - top + 8) + '" width="' + Math.round(h * svgW / (base - top + 8)) + '" height="' + h + '" aria-hidden="true">' +
    '<rect x="' + x0 + '" y="' + top + '" width="' + st + '" height="' + (base - top) + '" fill="currentColor"/>' +
    '<rect x="' + (x1 - st) + '" y="' + cy + '" width="' + st + '" height="' + (base - cy) + '" fill="currentColor"/>' +
    '<path d="M' + ax0 + ' ' + (cy + 6) + ' C' + ax0 + ' ' + (cy - r * 0.7) + ' ' + (ax0 + (ax1 - ax0) * 0.25) + ' ' + (cy - r) + ' ' + ((ax0 + ax1) / 2) + ' ' + (cy - r) + ' C' + (ax1 - (ax1 - ax0) * 0.2) + ' ' + (cy - r) + ' ' + ax1 + ' ' + (cy - r * 0.6) + ' ' + ax1 + ' ' + (cy + 1) + '" fill="none" stroke="currentColor" stroke-width="' + (st * 0.86) + '"/></svg>';
}
export function masterIconFor(mName, h) { const glyphIcon = masterIconHTML(mName); if (glyphIcon) return glyphIcon; const m = (app.font.project.masters || []).find((x) => x.name === mName); return nIconSVG((m && m.iconName) || defaultIconName(m), h); }
let el = null;
function render() {
  if (!el) return; const ms = app.font.masters; el.hidden = ms.length < 2 || !(curTab() && (curTab().type === 'edit' || curTab().type === 'font'));
  if (el.hidden) return; const n = curTab().type === 'edit' && activeGlyphName(); const gA = n && app.font.glyph(n); const sA = gA && gA.layers[app.master] && layerStruct(gA.layers[app.master]);
  const sig = JSON.stringify([ms, app.master, app.font.rev, n, (app.font.project.masters || []).map((m) => [m.iconName, m.customParams])]); if (el.dataset.sig === sig) return; el.dataset.sig = sig;
  el.innerHTML = ms.map((m, i) => { const bad = gA && gA.layers[m] && sA && layerStruct(gA.layers[m]) !== sA; return '<button class="mBtn' + (m === app.master ? ' on' : '') + (bad ? ' bad' : '') + '" data-mbi="' + i + '" title="' + esc(app.font.masterLabel(m)) + (i < 9 ? ' (Ctrl+' + (i + 1) + ')' : '') + (bad ? ' – not compatible with the active master' : '') + '">' + masterIconFor(m, 18) + '</button>'; }).join('');
}
export function initMasterBar() {
  const tb = document.getElementById('toolbar'); if (!tb || document.getElementById('masterIcons')) return;
  el = document.createElement('div'); el.id = 'masterIcons'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Masters');
  const vb = document.getElementById('viewBtns'); vb.after(el); /* L006/L007/L010: wie Glyphs-4-Bild hinter ⓘ, Raster, Liste */
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-mbi]'); if (b) setMaster(+b.dataset.mbi); });
  onChange(render); render();
}

/* Font Info › Masters: Symbol links vom Namen; Klick öffnet die Auswahl (25 n-Symbole oder eine Glyphe der Schrift) */
function iconPicker(btn, mi) {
  const p = app.font.project, m = p.masters[mi]; if (!m) return; document.querySelector('.mIconPop')?.remove();
  const cur = m.iconName || defaultIconName(m); const gp = (m.customParams || []).find((c) => c && c.name === 'Master Icon Glyph Name');
  const pop = document.createElement('div'); pop.className = 'mIconPop'; pop.setAttribute('role', 'dialog');
  let h = '<div class="mIconGrid">'; for (let di = 0; di < 5; di++) for (let wi = 0; wi < 5; wi++) { const n = iconNameOf(wi, di); h += '<button type="button" data-icn="' + n + '" class="' + (n === cur && !gp ? 'on' : '') + '" title="' + n.replace('_', ' ') + '">' + nIconSVG(n, 22) + '</button>'; }
  h += '</div><label class="mIconGl"><span>Glyph</span><input spellcheck="false" placeholder="glyph name" value="' + esc(gp ? gp.value : '') + '" title="Use a glyph of the font as the icon (custom parameter Master Icon Glyph Name)"></label>';
  pop.innerHTML = h; document.body.appendChild(pop); const r = btn.getBoundingClientRect(); pop.style.left = r.left + 'px'; pop.style.top = (r.bottom + 4) + 'px';
  const setGlyph = (v) => { m.customParams = (m.customParams || []).filter((c) => !(c && c.name === 'Master Icon Glyph Name')); if (v) m.customParams.push({ name: 'Master Icon Glyph Name', value: v }); };
  pop.addEventListener('click', (e) => { const b = e.target.closest('[data-icn]'); if (!b) return; m.iconName = b.dataset.icn; setGlyph(''); changed('font'); fiRender(); pop.remove(); });
  const inp = pop.querySelector('input'); inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { setGlyph(inp.value.trim()); changed('font'); fiRender(); pop.remove(); } if (e.key === 'Escape') pop.remove(); });
  setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (pop.contains(e.target)) return; document.removeEventListener('pointerdown', off, true); pop.remove(); }, true), 0);
}
fiHooks.masterIcon = (p, m, i) => '<button type="button" class="fiMIcon" data-micon="' + i + '" title="Master icon: click to choose">' + masterIconFor(m.name, 30) + '</button>';
document.addEventListener('click', (e) => { const b = e.target.closest('[data-micon]'); if (b) { e.stopPropagation(); iconPicker(b, +b.dataset.micon); } }, true);
fiHooks.masterListIcon = (n) => masterIconFor(n, 26); /* Font Info › Masters: Symbol je Master in der Liste links */
