// Flyfont – Vorschau an beliebiger Stelle des Designraums (Variable-Font-Regler) für die Vorschau unter der Zeichenfläche.
// Interpoliert Master, Zwischen-Ebenen und Wechsel-Ebenen wie der Export; Komponenten werden mit interpoliert.
import { app, changed, saveSettings } from './app.js';
import { compMatrix, transformPath } from './model.js';
import { interpolateGlyph, masterLocs } from './layers.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const axes = () => { const a = app.font.project.axes || []; return a.length ? a : [{ name: 'Weight', tag: 'wght' }]; };
// Achsenbereich aus den Mastern
export function axisRanges() { const ls = app.font.project.masters.map(masterLocs); return axes().map((a, i) => ({ name: a.name || a.tag, tag: a.tag, min: Math.min(...ls.map((l) => l[i])), max: Math.max(...ls.map((l) => l[i])) })); }
// Aktueller Vorschau-Ort oder null (= aktiver Master wie bisher)
export function vfLoc() {
  const s = app.settings.vfPreview; if (!s || s.mode === 'master') return null;
  if (s.mode === 'instance') { const ins = (app.font.project.instances || [])[s.instance | 0]; if (!ins) return null; return masterLocs(ins); }
  const r = axisRanges(); return r.map((a, i) => (s.locs && s.locs[i] != null ? Math.max(a.min, Math.min(a.max, +s.locs[i])) : a.min));
}
const cache = new Map(); let cacheRev = -1, cacheKey = '';
// Glyphe an einem Ort: { paths, width }
export function glyphAt(name, locs, depth = 0) {
  const ck = name + '@' + locs.join(','); if (app.font.rev !== cacheRev || cacheKey !== locs.join(',')) { cache.clear(); cacheRev = app.font.rev; cacheKey = locs.join(','); }
  if (cache.has(ck)) return cache.get(ck);
  const ip = interpolateGlyph(name, locs, { brackets: true, parts: true }); if (!ip) return null; const L = ip.layer;
  const paths = L.paths.slice();
  if (depth < 6) for (const c of L.components) { const sp = c.piece && Object.keys(c.piece).length ? app.font.smartPaths(c, app.master) : null; const sub = sp ? { paths: sp } : glyphAt(c.ref, locs, depth + 1); if (!sub) continue; const t = compMatrix(c); for (const P of sub.paths) paths.push(transformPath(P, t)); }
  const r = { paths, width: L.width, incompatible: !!ip.incompatible }; cache.set(ck, r); return r;
}
// Leiste über der Vorschau: Master / Instanz / freie Regler je Achse
export function renderVfBar(strip, redraw) {
  if (!strip) return; let bar = strip.querySelector('.vfBar');
  if (app.font.masters.length < 2) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.className = 'vfBar vfFloat'; strip.appendChild(bar);
    bar.addEventListener('input', (e) => { const s = app.settings.vfPreview || (app.settings.vfPreview = { mode: 'master' });
      if (e.target.dataset.vfax != null) { s.mode = 'custom'; s.locs = s.locs || axisRanges().map((a) => a.min); s.locs[+e.target.dataset.vfax] = +e.target.value; bar.querySelectorAll('[data-vfax="' + e.target.dataset.vfax + '"]').forEach((x) => { if (x !== e.target) x.value = e.target.value; }); bar.querySelector('select').value = 'custom'; }
      saveSettings(); redraw(); });
    bar.addEventListener('change', (e) => { if (e.target.tagName !== 'SELECT') return; const s = app.settings.vfPreview || (app.settings.vfPreview = {}); const v = e.target.value;
      if (v === 'master') s.mode = 'master'; else if (v === 'custom') { s.mode = 'custom'; s.locs = s.locs || masterLocs(app.font.project.masters.find((m) => m.name === app.master)); } else { s.mode = 'instance'; s.instance = +v.slice(1); s.locs = masterLocs((app.font.project.instances || [])[s.instance]); }
      saveSettings(); bar.dataset.sig = ''; renderVfBar(strip, redraw); redraw(); }); }
  const s = app.settings.vfPreview || { mode: 'master' }; const loc = vfLoc() || masterLocs(app.font.project.masters.find((m) => m.name === app.master));
  const sig = JSON.stringify([s.mode, s.instance, app.font.project.instances, app.font.project.masters.map(masterLocs), axes().map((a) => a.tag)]);
  if (bar.dataset.sig === sig) { bar.querySelectorAll('[data-vfax]').forEach((x) => { if (x !== document.activeElement) x.value = x.type === 'range' ? loc[+x.dataset.vfax] : Math.round(loc[+x.dataset.vfax] * 100) / 100; }); return; } bar.dataset.sig = sig;
  const ins = app.font.project.instances || [];
  bar.innerHTML = '<select title="Preview the text at a master, an instance or anywhere in the design space"><option value="master"' + (s.mode === 'master' || !s.mode ? ' selected' : '') + '>Active master</option>' +
    ins.map((x, i) => '<option value="i' + i + '"' + (s.mode === 'instance' && (s.instance | 0) === i ? ' selected' : '') + '>' + esc(x.name || 'Instance ' + (i + 1)) + '</option>').join('') +
    '<option value="custom"' + (s.mode === 'custom' ? ' selected' : '') + '>Custom</option></select>' +
    axisRanges().map((a, i) => '<label title="' + esc(a.name) + ' axis (' + esc(a.tag || '') + ')"><span>' + esc(a.tag || a.name) + '</span><input type="range" data-vfax="' + i + '" min="' + a.min + '" max="' + a.max + '" step="1" value="' + loc[i] + '"><input class="vfVal" type="number" data-vfax="' + i + '" value="' + Math.round(loc[i] * 100) / 100 + '"></label>').join('');
}
