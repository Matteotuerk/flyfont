// Ductus – Anker und Komponenten-Helfer:
// Set Anchors / Reset Anchors für mehrere Glyphen (Alt = alle Master), Ligatur-Anker top_1 … und caret_1 …,
// Komponente an einen bestimmten Anker hängen (top_2), automatische Ausrichtung ein/aus,
// „Show all glyphs using this glyph as component“.
import { app, changed, activeGlyphName, activeLayer, editLayer, editFont, toast, cmd, cmdById, hooks, curTab } from './app.js';
import { alignLayer } from './autoalign.js';
import { evApi } from './editview.js';
import { pathsBounds, transformPath, compMatrix } from './model.js';
import { compAnchors } from './compview.js';
import * as GW from '../engine/fontbuilder.js';
import { reveal } from './fontview.js';

const isFontTab = () => { const t = curTab(); return t && t.type === 'font'; };
const targets = () => (isFontTab() ? [...app.fontSel] : [activeGlyphName()].filter(Boolean));
const P = () => app.font.project;
const mVal = (master, k) => { const m = P().masters.find((x) => x.name === master) || {}; return m[k] != null ? +m[k] : +P()[k]; };
const ASC = new Set('bdfhklt'.split('').concat(['germandbls', 'thorn', 'eth', 'lslash', 'dcaron', 'lcaron']));
const OGONEK = new Set(['A', 'E', 'I', 'O', 'U', 'a', 'e', 'i', 'o', 'u']);
// Anzahl der Teile einer Ligatur aus dem Namen (f_f_i → 3, fi → Rezept, lam_alef-ar → 2)
const allMarks = (name) => { const ps = name.split('.')[0].split('_').filter(Boolean); return ps.length > 1 && ps.every((x) => (GW.glyphInfo(x) || {}).category === 'Mark'); };
export function ligatureParts(name) {
  const base = name.split('.')[0].replace(/-[a-z]+$/i, ''); if (base.includes('_')) return allMarks(base) ? 1 : base.split('_').filter(Boolean).length;
  const info = GW.glyphInfo(name) || {}; if (info.recipe && info.recipe.length > 1) return info.recipe.length;
  if (info.subCategory === 'Ligature') { const known = { fi: 2, fl: 2, ff: 2, ffi: 3, ffl: 3, ij: 2, IJ: 2, oe: 2, OE: 2, ae: 2, AE: 2 }; return known[base] || 2; }
  return 1;
}
// Übliche Anker einer Glyphe an ihrer üblichen Stelle (wie Glyphs‘ Set Anchors: aus Kategorie, Groß-/Kleinschreibung, Ligatur)
export function defaultAnchors(name, master) {
  const font = app.font; const b = font.bounds(name, master); const L = font.layer(name, master); if (!L) return [];
  let info = GW.glyphInfo(name.split('.')[0]) || GW.glyphInfo(name) || {};
  if (!info.category && allMarks(name)) info = { ...info, category: 'Mark' };
  const xh = mVal(master, 'xHeight'), ch = mVal(master, 'capHeight'), asc = mVal(master, 'ascender');
  const R = Math.round; const cx = b ? R((b.xMin + b.xMax) / 2) : R(L.width / 2);
  const isCase = /\.case\b/.test(name) || info.case === 'upper';
  if (info.category === 'Mark') {
    if (!b) return [];
    const above = (b.yMin + b.yMax) / 2 > xh / 2;
    if (above) { const base = /\.case\b/.test(name) ? ch : xh; return [{ name: '_top', x: cx, y: base }, { name: 'top', x: cx, y: R(b.yMax + Math.max(20, (b.yMax - base) * 0.25)) }]; }
    if (/cedilla|ogonek/.test(name)) return [{ name: name.includes('ogonek') ? '_ogonek' : '_bottom', x: cx, y: 0 }];
    return [{ name: '_bottom', x: cx, y: 0 }, { name: 'bottom', x: cx, y: R(b.yMin - Math.max(20, -b.yMin * 0.25)) }];
  }
  if (/^_(segment|brush)\./.test(name)) { /* Handbuch D131: Segment-/Pinsel-Bauteile bekommen start und end (Enden des offenen Pfads, sonst links/rechts mittig) */
    const P = (L.paths || []).find((q) => !q.closed && q.pts.length > 1);
    if (P) { const a0 = P.pts[0].a, a1 = P.pts[P.pts.length - 1].a; const [s0, s1] = a0[0] <= a1[0] ? [a0, a1] : [a1, a0]; return [{ name: 'start', x: R(s0[0]), y: R(s0[1]) }, { name: 'end', x: R(s1[0]), y: R(s1[1]) }]; }
    const my = b ? R((b.yMin + b.yMax) / 2) : 0; return [{ name: 'start', x: b ? R(b.xMin) : 0, y: my }, { name: 'end', x: b ? R(b.xMax) : R(L.width), y: my }];
  }
  const n = ligatureParts(name);
  if (n > 1) { // Ligatur: top_1 … top_n über den Teilen, caret_1 … zwischen den Teilen
    const w = L.width; const out = [];
    const topY = (k) => { const ch1 = (name.split('.')[0].split('_')[k] || ''); return ch1 && /^[A-Z]/.test(ch1) ? ch : ASC.has(ch1) ? asc : xh; };
    for (let k = 0; k < n; k++) out.push({ name: 'top_' + (k + 1), x: R(w * (k + 0.5) / n), y: topY(k) });
    for (let k = 0; k < n; k++) out.push({ name: 'bottom_' + (k + 1), x: R(w * (k + 0.5) / n), y: 0 });
    for (let k = 1; k < n; k++) out.push({ name: 'caret_' + k, x: R(w * k / n), y: 0 });
    return out;
  }
  if (info.category !== 'Letter' && info.category !== 'Number') return [];
  const top = isCase ? ch : ASC.has(name.split('.')[0]) ? asc : xh;
  const out = [{ name: 'top', x: cx, y: top }, { name: 'bottom', x: cx, y: 0 }];
  if (OGONEK.has(name.split('.')[0]) && b) out.push({ name: 'ogonek', x: R(b.xMax - (b.xMax - b.xMin) * 0.12), y: 0 });
  return out;
}
// Set Anchors: fehlende Anker ergänzen; reset = übliche Anker an die übliche Stelle zurück (eigene Anker bleiben)
export function setAnchors(reset, allMasters) {
  const names = targets(); if (!names.length) { toast('Select glyphs first.', 'info'); return; }
  const ms = allMasters ? app.font.masters : [app.master]; let added = 0, moved = 0, glyphs = 0, removed = 0;
  const fn = (L, name, m) => { let did = false; if (reset && L.anchors.length) { /* Handbuch: Reset Anchors löscht alle vorhandenen Anker und beginnt neu */ const keep = new Map(L.anchors.map((a) => [a.name, a])); L.anchors = []; for (const a of defaultAnchors(name, m)) { const ex = keep.get(a.name); if (ex && (ex.x !== a.x || ex.y !== a.y)) moved++; else if (!ex) added++; L.anchors.push(a); } for (const n of keep.keys()) if (!L.anchors.some((a) => a.name === n)) removed++; glyphs++; return; } for (const a of defaultAnchors(name, m)) { const ex = L.anchors.find((x) => x.name === a.name); if (!ex) { L.anchors.push(a); added++; did = true; } else if (reset && (ex.x !== a.x || ex.y !== a.y)) { ex.x = a.x; ex.y = a.y; moved++; did = true; } } if (did) glyphs++; };
  if (names.length === 1 && !isFontTab() && !allMasters) editLayer(reset ? 'Reset Anchors' : 'Set Anchors', (L) => fn(L, names[0], app.master));
  else editFont(reset ? 'Reset Anchors' : 'Set Anchors', (f) => { for (const n of names) for (const m of ms) { const g = f.glyph(n); if (g && g.layers[m]) fn(g.layers[m], n, m); } });
  toast(added || moved || removed ? [added ? added + ' anchor(s) added' : '', moved ? moved + ' moved back' : '', removed ? removed + ' removed' : ''].filter(Boolean).join(', ') + ' in ' + glyphs + ' glyph(s)' + (allMasters ? ' (all masters)' : '') + '.' : 'All anchors are already there.', added || moved ? 'ok' : 'info');
}

// ---- Komponenten ----
const selComps = () => { const L = activeLayer(); if (!L) return []; return [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]).filter((i) => L.components[i]); };
// Komponente an einen bestimmten Anker des Grundbuchstabens hängen (z. B. Akzent auf top_2 einer Ligatur)
export function hostAnchors(L, k) { const out = []; for (let j = 0; j < L.components.length; j++) { if (j === k) continue; for (const a of compAnchors(L.components[j], app.font.masterOfKey(activeGlyphName(), app.master))) if (a.name[0] !== '_') out.push(a); } /* durch die Transformation, gespiegelt: top ↔ bottom */ for (const a of L.anchors) if (a.name[0] !== '_') out.push(a); return out; }
export function attachTo(anchor) {
  const ks = selComps(); if (!ks.length) return; let ok = 0;
  editLayer('Attach to Anchor', (L) => { for (const k of ks) { const c = L.components[k]; const C = app.font.layer(c.ref, app.master); const mine = C && C.anchors.find((a) => a.name[0] === '_' && (anchor.startsWith(a.name.slice(1)) || a.name === '_' + anchor.replace(/_\d+$/, '')));
    const host = hostAnchors(L, k).find((a) => a.name === anchor); if (!host) continue; c.anchor = anchor; if (mine) { c.x = Math.round(host.x - mine.x); c.y = Math.round(host.y - mine.y); } ok++; } });
  if (ok) toast('Attached to “' + anchor + '”.', 'ok');
}
export function toggleAutoAlign() {
  const ks = selComps(); const L = activeLayer(); if (!ks.length) return; const off = L.components[ks[0]].alignment !== -1;
  editLayer('Automatic Alignment', (LL) => { for (const k of ks) { const c = LL.components[k]; if (off) c.alignment = -1; else delete c.alignment; } if (!off) { const g = app.font.glyph(activeGlyphName()); if (g) alignLayer(app.font, g, app.master); } }); /* Handbuch: erneutes Einschalten richtet sofort wieder aus */
  toast(off ? 'Automatic alignment off: the component stays where you put it.' : 'Automatic alignment on: the component follows its anchors and the base glyph again.', 'ok', 4000);
}
// Alle Glyphen, die diese Glyphe als Komponente benutzen (in irgendeinem Master), in einem neuen Reiter
export function usersOf(name) { return app.font.glyphs.filter((g) => g.name !== name && Object.values(g.layers).some((L) => L && (L.components || []).some((c) => c.ref === name))).map((g) => g.name); }
export function showComponentUsers() {
  const n = isFontTab() ? [...app.fontSel][0] : (() => { const ks = selComps(); const L = activeLayer(); return ks.length ? L.components[ks[0]].ref : activeGlyphName(); })();
  if (!n) return; const us = usersOf(n);
  if (!us.length) { toast('No glyph uses “' + n + '” as a component.', 'info'); return; }
  window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: us, newTab: true } }));
  toast(us.length + ' glyph(s) use “' + n + '” as a component.', 'ok');
}

// Komponente an die erste Stelle (Basis für Ausrichtung und Breite)
export function makeFirst() {
  const ks = selComps(); if (ks.length !== 1 || ks[0] === 0) return; const k = ks[0];
  editLayer('Make First', (L) => { const [c] = L.components.splice(k, 1); L.components.unshift(c); });
  app.sel.clear(); app.sel.add('k:0'); changed('sel');
}
export function lockComponents(on) {
  const ks = on ? selComps() : null; let n = 0;
  editLayer(on ? 'Lock Component' : 'Unlock Components', (L) => { L.components.forEach((c, i) => { if (on && ks.includes(i)) { c.locked = true; n++; } else if (!on && c.locked) { delete c.locked; n++; } }); });
  if (on) { app.sel.clear(); changed('sel'); }
  toast(on ? n + ' component(s) locked: they can no longer be selected or moved. Right-click › Unlock Components.' : n + ' component(s) unlocked.', 'ok', 3500);
}
export function showInFontView() {
  const ks = selComps(); const L = activeLayer(); const n = ks.length ? L.components[ks[0]].ref : activeGlyphName(); if (!n) return;
  const i = app.tabs.findIndex((t) => t.type === 'font'); const b = document.querySelector('#tabs [data-tab="' + i + '"]'); if (b) b.click();
  reveal(n);
}
// Gewählter Anker: alle Marks, die daran passen, grau als Vorschau (wie Glyphs)
export function drawMarkPreview(ctx, L, T) {
  if (app.sel.size !== 1) return; const s = [...app.sel][0]; if (s[0] !== 'a') return; const A = L.anchors[+s.split(':')[1]]; if (!A || A.name[0] === '_') return;
  const want = '_' + A.name.replace(/_\d+$/, ''); const f = app.font; let n = 0;
  ctx.save(); ctx.beginPath();
  for (const g of f.glyphs) {
    if (n >= 40) break; const M = f.layer(g.name, f.masterOfKey(g.name, app.master)); if (!M || !M.anchors) continue; const ma = M.anchors.find((a) => a.name === want); if (!ma) continue;
    const dx = A.x - ma.x, dy = A.y - ma.y; n++;
    for (const P of f.flatPaths(g.name, app.master)) { const q = P.pts; if (!q.length) continue; const m = (p) => T([p[0] + dx, p[1] + dy]); let a = m(q[0].a); ctx.moveTo(a[0], a[1]);
      for (let i = 1; i <= q.length; i++) { if (i === q.length && !P.closed) break; const pr = q[i - 1], cu = q[i % q.length]; const c1 = m(pr.r), c2 = m(cu.l); a = m(cu.a); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], a[0], a[1]); }
      if (P.closed) ctx.closePath(); }
  }
  ctx.fillStyle = 'rgba(110,125,160,0.16)'; ctx.fill('nonzero'); ctx.strokeStyle = 'rgba(110,125,160,0.35)'; ctx.lineWidth = 0.6; ctx.stroke(); ctx.restore();
}

export function initAnchors() {
  // vorhandene Befehle Set/Reset Anchors erweitern: mehrere Glyphen (Schriftübersicht), Alt = alle Master
  const sa = cmdById.get('autoAnchors'), ra = cmdById.get('resetAnchors');
  if (sa) { sa.run = () => setAnchors(false, false); sa.enabled = () => targets().length > 0; }
  if (ra) { ra.run = () => setAnchors(true, false); ra.enabled = () => targets().length > 0; }
  cmd('autoAnchorsAll', '', 'Set Anchors in All Masters', 'Ctrl+Alt+U', () => setAnchors(false, true), { enabled: () => targets().length > 0, syn: 'anchors all masters' });
  cmd('resetAnchorsAll', '', 'Reset Anchors in All Masters', 'Ctrl+Alt+Shift+U', () => setAnchors(true, true), { enabled: () => targets().length > 0 });
  cmd('showCompUsers', '', 'Show all glyphs using this glyph as component', '', showComponentUsers, { enabled: () => targets().length > 0 || selComps().length > 0, syn: 'component users where used composites' });
  cmd('toggleAutoAlign', '', () => { const L = activeLayer(); const ks = selComps(); return ks.length && L.components[ks[0]].alignment === -1 ? 'Enable Automatic Alignment' : 'Disable Automatic Alignment'; }, '', toggleAutoAlign, { enabled: () => selComps().length > 0, syn: 'automatic alignment component' });
  cmd('makeFirstComp', '', 'Make First', '', makeFirst, { enabled: () => selComps().length === 1 && selComps()[0] > 0, syn: 'component order base' });
  cmd('lockComp', '', 'Lock Component', '', () => lockComponents(true), { enabled: () => selComps().length > 0, syn: 'lock component fix' });
  cmd('unlockComps', '', 'Unlock Components', '', () => lockComponents(false), { enabled: () => { const L = activeLayer(); return !!(L && L.components.some((c) => c.locked)); } });
  cmd('showInFontView', '', 'Show Glyph in Font View', '', showInFontView, { enabled: () => !isFontTab() && !!activeGlyphName() });
  hooks.ctx.push((d, ids) => {
    if (d.where === 'font') { if (!d.glyph) return ids; return ids.concat(['-', 'autoAnchors', 'resetAnchors', 'showCompUsers']); }
    const ks = selComps(); let out = ids.slice();
    /* nur Komponenten gewählt: Pfad-Befehle (Reverse Contours, Startpunkt, Verbinden …) passen nicht */
    if (ks.length && [...app.sel].every((k) => k[0] === 'k')) { const PATH_ONLY = ['toggleSmooth', 'setStart', 'reverse', 'reverseSelected', 'connectNodes', 'closePaths', 'reconnectNodes', 'openCorner', 'sharpenCorner', 'addCorner', 'addHHint', 'addVHint', 'lockPath', 'focusPath']; out = out.filter((x) => !PATH_ONLY.includes(x)); out = out.filter((x, i) => x !== '-' || (i > 0 && out[i - 1] !== '-')); }
    if (ks.length) { const L = activeLayer(); const host = hostAnchors(L, ks[0]); const items = host.map((a) => ({ label: a.name, checked: L.components[ks[0]].anchor === a.name, run: () => attachTo(a.name) }));
      out.unshift('makeFirstComp', 'decomposeSel', 'toggleAutoAlign', 'lockComp', '-'); if (items.length) out.push('-', { sub: 'Attach to Anchor', items }); out.push('showCompUsers', 'showInFontView'); }
    else if (activeGlyphName()) { out.push('-');
      /* Handbuch: Rechtsklick auf eine gesperrte Komponente bietet „Unlock“ für genau diese */
      { const L = activeLayer(); const pt = evApi && evApi.uiState && evApi.uiState().ctxPoint; if (L && pt) { const k = L.components.findIndex((c) => { if (!c.locked) return false; const b = pathsBounds(app.font.flatPaths(c.ref, app.master).map((P) => transformPath(P, compMatrix(c)))); return b && pt[0] >= b.xMin && pt[0] <= b.xMax && pt[1] >= b.yMin && pt[1] <= b.yMax; });
        if (k >= 0) out.push({ label: 'Unlock Component', run: () => { editLayer('Unlock Component', (LL) => { delete LL.components[k].locked; }); app.sel.clear(); app.sel.add('k:' + k); changed('sel'); } }); } }
      if (activeLayer() && activeLayer().components.some((c) => c.locked)) out.push('unlockComps'); out.push('showCompUsers', 'showInFontView'); }
    return out;
  });
}
