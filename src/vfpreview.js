// Ductus – Vorschau an beliebiger Stelle des Designraums (Variable-Font-Regler) für die Vorschau unter der Zeichenfläche.
// Interpoliert Master, Zwischen-Ebenen und Wechsel-Ebenen wie der Export; Komponenten werden mit interpoliert.
import { app, changed, saveSettings, onChange, curTab } from './app.js';
import { compMatrix, transformPath } from './model.js';
import { interpolateGlyph, masterLocs } from './layers.js';
import { virtualMasters } from '../engine/varmodel.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const axes = () => { const a = app.font.project.axes || []; return a.length ? a : [{ name: 'Weight', tag: 'wght' }]; };
// Achsenbereich aus den Mastern
export function axisRanges() { const ls = app.font.project.masters.map(masterLocs).concat(virtualMasters(app.font.project).map((v) => v.locs)); return axes().map((a, i) => ({ name: a.name || a.tag, tag: a.tag, min: Math.min(...ls.map((l) => l[i])), max: Math.max(...ls.map((l) => l[i])) })); }
// Aktueller Vorschau-Ort oder null (= aktiver Master wie bisher)
export function vfLoc() {
  const s = app.settings.vfPreview; if (!s || s.mode === 'master' || s.mode === 'all') return null;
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
// Achse als Animation hin und her abspielen (zum Prüfen von Wechsel-Ebenen, Formsprüngen und Interpolation)
const PLAY = '<svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 1 L9 5 L2 9 Z" fill="currentColor"/></svg>';
const PAUSE = '<svg width="10" height="10" viewBox="0 0 10 10"><rect x="2" y="1" width="2.2" height="8" fill="currentColor"/><rect x="5.8" y="1" width="2.2" height="8" fill="currentColor"/></svg>';
let play = null;
export function stopPlay() { if (!play) return; cancelAnimationFrame(play.raf); const b = play.bar.querySelector('[data-vfplay="' + play.i + '"]'); if (b) b.innerHTML = PLAY; play = null; saveSettings(); }
function togglePlay(bar, i, redraw) {
  const was = play && play.i === i; stopPlay(); if (was) return;
  const s = app.settings.vfPreview || (app.settings.vfPreview = {}); const R = axisRanges(); if (!R[i] || R[i].max <= R[i].min) return;
  s.locs = ((s.mode === 'custom' && s.locs) || vfLoc() || R.map((a) => a.min)).slice(); s.mode = 'custom';
  const sel = (bar.closest('.pvBottom') || bar).querySelector('.vfBar select'); if (sel) sel.value = 'custom';
  play = { i, bar, dir: 1, t: performance.now(), raf: 0 }; bar.querySelector('[data-vfplay="' + i + '"]').innerHTML = PAUSE;
  const step = (now) => {
    if (!play || !bar.isConnected) { play = null; return; } const a = R[i]; const dt = Math.min(0.1, (now - play.t) / 1000); play.t = now;
    let v = s.locs[i] + play.dir * (a.max - a.min) * dt / 3; if (v >= a.max) { v = a.max; play.dir = -1; } if (v <= a.min) { v = a.min; play.dir = 1; }
    s.locs[i] = v; bar.querySelectorAll('[data-vfax="' + i + '"]').forEach((x) => { x.value = x.type === 'range' ? v : Math.round(v); }); redraw();
    play.raf = requestAnimationFrame(step);
  };
  play.raf = requestAnimationFrame(step);
}
export function renderVfBar(strip, redraw) {
  if (!strip) return; let bar = strip.querySelector('.vfBar');
  const multi = app.font.masters.length > 1; /* Glyphs 4: Instanz-Popup unten links, auch bei nur einem Master */
  /* L111: Achsenregler in eigenem Kasten hinter Invertieren/Flip (Handbuch: Invertieren direkt neben dem Popup) */
  let axb = strip.querySelector('.vfAxBar'); if (!axb) { axb = document.createElement('div'); axb.className = 'vfBar vfFloat vfAxBar'; pvBottom(strip).appendChild(axb);
    axb.addEventListener('click', (e) => { const b = e.target.closest('[data-vfplay]'); if (b) togglePlay(axb, +b.dataset.vfplay, redraw); });
    axb.addEventListener('input', (e) => { if (e.target.dataset.vfax == null) return; const s = app.settings.vfPreview || (app.settings.vfPreview = { mode: 'master' }); s.mode = 'custom'; s.locs = s.locs || axisRanges().map((a) => a.min); s.locs[+e.target.dataset.vfax] = +e.target.value;
      axb.querySelectorAll('[data-vfax="' + e.target.dataset.vfax + '"]').forEach((x) => { if (x !== e.target) x.value = e.target.value; }); const sel = strip.querySelector('.vfBar select'); if (sel) sel.value = 'custom'; saveSettings(); redraw(); }); }
  if (!bar) { bar = document.createElement('div'); bar.className = 'vfBar vfFloat'; pvBottom(strip).prepend(bar);
    bar.addEventListener('click', (e) => { const eye = e.target.closest('[data-vfeye]'); if (!eye) return; const h = app.settings.vfHidden || (app.settings.vfHidden = []); const n = eye.dataset.vfeye; const k = h.indexOf(n); if (k < 0) h.push(n); else h.splice(k, 1); saveSettings(); bar.dataset.sig = ''; renderVfBar(strip, redraw); redraw(); });
    bar.addEventListener('click', (e) => { const b = e.target.closest('[data-vfplay]'); if (b) togglePlay(bar, +b.dataset.vfplay, redraw); });
    bar.addEventListener('input', (e) => { const s = app.settings.vfPreview || (app.settings.vfPreview = { mode: 'master' });
      if (e.target.dataset.vfax != null) { s.mode = 'custom'; s.locs = s.locs || axisRanges().map((a) => a.min); s.locs[+e.target.dataset.vfax] = +e.target.value; bar.querySelectorAll('[data-vfax="' + e.target.dataset.vfax + '"]').forEach((x) => { if (x !== e.target) x.value = e.target.value; }); bar.querySelector('select').value = 'custom'; }
      saveSettings(); redraw(); });
    bar.addEventListener('change', (e) => { if (e.target.tagName !== 'SELECT') return; const s = app.settings.vfPreview || (app.settings.vfPreview = {}); const v = e.target.value;
      if (v === 'master') s.mode = 'master'; else if (v === 'all') s.mode = 'all'; else if (v === 'custom') { s.mode = 'custom'; s.locs = s.locs || masterLocs(app.font.project.masters.find((m) => m.name === app.master)); } else { s.mode = 'instance'; s.instance = +v.slice(1); s.locs = masterLocs((app.font.project.instances || [])[s.instance]); }
      saveSettings(); bar.dataset.sig = ''; renderVfBar(strip, redraw); redraw(); }); }
  const s = app.settings.vfPreview || { mode: 'master' }; const loc = vfLoc() || masterLocs(app.font.project.masters.find((m) => m.name === app.master));
  const sig = JSON.stringify([s.mode, s.instance, app.font.project.instances, app.font.project.masters.map(masterLocs), axes().map((a) => a.tag), app.settings.vfHidden]);
  if (bar.dataset.sig === sig) { axb.querySelectorAll('[data-vfax]').forEach((x) => { if (x !== document.activeElement) x.value = x.type === 'range' ? loc[+x.dataset.vfax] : Math.round(loc[+x.dataset.vfax] * 100) / 100; }); return; } bar.dataset.sig = sig;
  const ins = app.font.project.instances || [];
  bar.innerHTML = '<select title="Preview at an instance; “-” shows the master used in the Edit view; Custom = anywhere in the design space"><option value="master"' + (s.mode === 'master' || !s.mode ? ' selected' : '') + '>-</option>' +
    ins.map((x, i) => '<option value="i' + i + '"' + (s.mode === 'instance' && (s.instance | 0) === i ? ' selected' : '') + '>' + esc(x.name || 'Instance ' + (i + 1)) + '</option>').join('') +
    (multi ? '<option value="custom"' + (s.mode === 'custom' ? ' selected' : '') + '>Custom</option>' : '') + (ins.length ? '<option value="all"' + (s.mode === 'all' ? ' selected' : '') + '>Show All Instances</option>' : '') + '</select>' +
    (s.mode === 'all' ? '<span class="vfEyes">' + ins.map((x) => { const off = (app.settings.vfHidden || []).includes(x.name || ''); return '<button type="button" class="vfEye' + (off ? '' : ' on') + '" data-vfeye="' + esc(x.name || '') + '" title="' + (off ? 'Show ' : 'Hide ') + esc(x.name || '') + '">' + EYE + esc(x.name || '') + '</button>'; }).join('') + '</span>' : '') +
    '';
  axb.style.display = multi ? '' : 'none'; axb.innerHTML = (!multi ? '' : axisRanges().map((a, i) => '<label title="' + esc(a.name) + ' axis (' + esc(a.tag || '') + ')"><span>' + esc(a.tag || a.name) + '</span><input type="range" data-vfax="' + i + '" min="' + a.min + '" max="' + a.max + '" step="1" value="' + loc[i] + '"><input class="vfVal" type="number" data-vfax="' + i + '" value="' + Math.round(loc[i] * 100) / 100 + '"><button type="button" class="vfPlay" data-vfplay="' + i + '" title="Play: run this axis back and forth (click again to pause)">' + (play && play.i === i ? PAUSE : PLAY) + '</button></label>').join(''));
}
const EYE = '<svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M1.8 10 C4.2 5.6 7 4.2 10 4.2 C13 4.2 15.8 5.6 18.2 10 C15.8 14.4 13 15.8 10 15.8 C7 15.8 4.2 14.4 1.8 10 Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.8" fill="currentColor"/></svg>';
/* gemeinsame Leiste unten links in der Vorschau: Instanz-Popup, daneben Invertieren/Spiegeln */
export function pvBottom(strip) { let b = strip.querySelector('.pvBottom'); if (!b) { b = document.createElement('div'); b.className = 'pvBottom'; strip.appendChild(b); } return b; }

/* Show All Instances (wie Glyphs): aktive Glyphe in jeder Instanz nebeneinander; gibt Positionen für Doppelklick zurück */
export function allInstancesItems() {
  const s = app.settings.vfPreview; const ins = app.font.project.instances || []; if (!s || s.mode !== 'all' || !ins.length) return null;
  const hid = app.settings.vfHidden || []; return ins.filter((x) => x.exports !== false && x.active !== false && !hid.includes(x.name || '')).map((x) => ({ name: x.name || '', locs: masterLocs(x) }));
}

/* L076 (hb TrueType Instructor): Instanz-Popup unten links neben dem Auge, auch ohne Vorschau. Gleiche Wahl wie in der
   Vorschau; der TT-Instructor überlagert damit die gewählte Instanz (blau vor, rot nach dem Hinting). */
export function renderInstPop() {
  const eye = document.getElementById('pvEye'); if (!eye || !app.font) return; let sel = document.getElementById('instPop');
  if (!sel) { sel = document.createElement('select'); sel.id = 'instPop'; sel.title = 'Instance shown in the preview and overlaid by the TrueType Instructor; “-” = the master of the Edit view'; eye.after(sel);
    sel.addEventListener('change', () => { const s = app.settings.vfPreview || (app.settings.vfPreview = {}); const v = sel.value;
      if (v === 'master') s.mode = 'master'; else if (v === 'custom') s.mode = 'custom'; else { s.mode = 'instance'; s.instance = +v.slice(1); s.locs = masterLocs((app.font.project.instances || [])[s.instance]); }
      saveSettings(); sel.blur(); changed('view'); }); }
  const ins = (app.font.project.instances || []).filter((x) => x.type !== 'variable'); const t = curTab();
  const show = !!t && t.type === 'edit' && ins.length > 0 && !app.settings.preview; sel.style.display = show ? '' : 'none'; if (!show) return;
  const s = app.settings.vfPreview || { mode: 'master' }; const all = app.font.project.instances || [];
  const sig = JSON.stringify([s.mode, s.instance, all.map((x) => x.name + '|' + x.type)]); if (sel.dataset.sig === sig) return; sel.dataset.sig = sig;
  sel.innerHTML = '<option value="master">-</option>' + all.map((x, i) => (x.type === 'variable' ? '' : '<option value="i' + i + '"' + (s.mode === 'instance' && (s.instance | 0) === i ? ' selected' : '') + '>' + esc(x.name || 'Instance ' + (i + 1)) + '</option>')).join('') + (s.mode === 'custom' ? '<option value="custom" selected>Custom</option>' : '');
  if (s.mode === 'master' || !s.mode || s.mode === 'all') sel.value = 'master';
}
if (typeof window !== 'undefined') window.__ffLocs = masterLocs;
if (typeof window !== 'undefined') setTimeout(() => onChange(() => renderInstPop()), 0);
