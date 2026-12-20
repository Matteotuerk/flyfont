// Flyfont – Bauteile: Corner Components (_corner.*), Cap Components (_cap.*), Segment Components (_segment.*) und Brushes (_brush.*)
// Die Bauteile hängen an Punkten der Pfade (L.parts: { type, name, at:[Pfad, Punkt], to?, raw:{options, scale …} }).
// Die Engine rechnet die Formen (wie beim .glyphs-Import); hier: Anwenden fürs Zeichnen/Exportieren, Bedienung, Palette.
import { app, changed, onChange, activeGlyphName, activeLayer, activeKey, editLayer, editFont, recordLayers, toast, cmd, hooks, curTab } from './app.js';
import { partsHook, clone, newLayer, pathsBounds } from './model.js';
import { applyParts } from './partsgeom.js';
export { applyParts };
import { tracePath } from './geom.js';
import { dialog } from './main.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const PART_PREFIX = { corner: '_corner.', cap: '_cap.', segment: '_segment.', brush: '_brush.' };
const LABEL = { corner: 'Corner Component', cap: 'Cap Component', segment: 'Segment Component', brush: 'Brush' };

// ---- Bauteile an der aktiven Ebene ----
const selNodes = () => [...app.sel].filter((k) => k[0] === 'n').map((k) => k.split(':').slice(1).map(Number));
export function partGlyphs(type) { const pre = PART_PREFIX[type]; return app.font.glyphs.filter((g) => g.name.startsWith(pre)).map((g) => g.name); }
// Auswahl-Dialog mit Suche (wie Glyphs: Liste der passenden Teil-Glyphen); bietet an, ein neues Bauteil anzulegen
async function pickPart(type) {
  const list = partGlyphs(type);
  const body = '<p class="dlgHint">' + (list.length ? 'Choose the ' + LABEL[type].toLowerCase() + '. The glyph names start with “' + PART_PREFIX[type] + '”.' : 'There is no glyph starting with “' + PART_PREFIX[type] + '” yet. Flyfont can create one with a simple starting shape that you then redraw.') + '</p>' +
    (list.length ? '<input id="ppSearch" type="text" placeholder="Search" spellcheck="false"><div class="dlgList" id="ppList">' + list.map((n, i) => '<button data-pp="' + esc(n) + '" class="' + (i === 0 ? 'on' : '') + '">' + esc(n) + '</button>').join('') + '</div>' : '') +
    '<label class="dlgRow"><span>New part named</span><input id="ppNew" value="' + esc(PART_PREFIX[type] + (type === 'corner' ? 'serif' : type === 'cap' ? 'round' : type === 'segment' ? 'wave' : 'calligraphic')) + '"></label>';
  let chosen = list[0] || null;
  const r = await dialog('Add ' + LABEL[type], body, [{ label: 'Cancel', value: null }, { label: 'Create New Part', value: 'new' }, { label: 'Add', primary: true, value: 'ok' }], { onInput: (e) => {
    if (e.target.id === 'ppSearch') { const q = e.target.value.toLowerCase(); let first = null; document.querySelectorAll('#ppList [data-pp]').forEach((b) => { const v = b.dataset.pp.toLowerCase().includes(q); b.hidden = !v; b.classList.remove('on'); if (v && !first) first = b; }); if (first) { first.classList.add('on'); chosen = first.dataset.pp; } } } });
  if (r === 'new' || (r === 'ok' && !chosen)) { const nn = document.getElementById('ppNew').value.trim(); if (!nn) return null; return createPartGlyph(type, nn.startsWith(PART_PREFIX[type]) ? nn : PART_PREFIX[type] + nn); }
  return r === 'ok' ? chosen : null;
}
// Klick in der Liste wählt
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#ppList [data-pp]'); if (!b) return; document.querySelectorAll('#ppList [data-pp]').forEach((x) => x.classList.toggle('on', x === b)); const s = document.getElementById('ppSearch'); if (s) { s.value = b.dataset.pp; s.dispatchEvent(new Event('input', { bubbles: true })); } });
document.addEventListener('dblclick', (e) => { const b = e.target.closest && e.target.closest('#ppList [data-pp]'); if (!b) return; const ok = [...document.querySelectorAll('#dlgBtns [data-i]')].pop(); if (ok) ok.click(); });
// Neue Teil-Glyphe mit Startform, nicht exportiert, Anker wie Glyphs sie erwartet
export function createPartGlyph(type, name) {
  if (app.font.glyph(name)) return name;
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  editFont('New ' + LABEL[type], (f) => {
    const g = f.addGlyph(name); g.export = false; g.unicode = null;
    for (const m of f.masters) {
      const L = newLayer(type === 'corner' ? 0 : 600); g.layers[m] = L;
      if (type === 'corner') { L.width = 0; L.paths = [{ closed: false, pts: [pt(0, 0), pt(0, -30), pt(60, -30), pt(60, 0)] }]; L.anchors = []; }
      else if (type === 'cap') { L.width = 100; L.paths = [{ closed: false, pts: [pt(0, 0), { a: [50, 40], l: [20, 40], r: [80, 40], smooth: true }, pt(100, 0)] }]; }
      else if (type === 'segment') { L.width = 400; L.paths = [{ closed: false, pts: [pt(0, 0), { a: [100, 40], l: [60, 40], r: [140, 40], smooth: true }, { a: [300, -40], l: [260, -40], r: [340, -40], smooth: true }, pt(400, 0)] }]; L.anchors = [{ name: 'start', x: 0, y: 0 }, { name: 'end', x: 400, y: 0 }]; }
      else { L.width = 400; L.paths = [{ closed: true, pts: [pt(0, -40), pt(400, -10), pt(400, 10), pt(0, 40)] }]; L.anchors = [{ name: 'start', x: 0, y: 0 }, { name: 'end', x: 400, y: 0 }]; }
    }
  });
  toast('Created “' + name + '” (not exported). Open it to draw the part – every glyph that uses it updates.', 'ok', 5000);
  return name;
}
// Bauteile gehören in alle Master (sonst passt die Interpolation nicht): gleich in jede Ebene mit gleichem Pfadaufbau mit einfügen
function everyLayer(label, fn) {
  const name = activeGlyphName(); const g = app.font.glyph(name); const k0 = activeKey(); const L0 = g.layers[k0];
  const shape = (L) => L.paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length).join(',');
  const keys = Object.keys(g.layers).filter((k) => k !== k0 && (!g.layers[k].meta || g.layers[k].meta.kind !== 'backup') && shape(g.layers[k]) === shape(L0));
  const map = {}; for (const k of keys) { const b = clone(g.layers[k]); fn(g.layers[k], k); if (JSON.stringify(b) !== JSON.stringify(g.layers[k])) map[k] = { before: b, after: clone(g.layers[k]) }; }
  const before = clone(L0); fn(L0, k0); map[k0] = { before, after: clone(L0) };
  recordLayers(label, name, map); return Object.keys(map).length;
}
function addPart(type, name, at, to) {
  const n = everyLayer('Add ' + LABEL[type], (L) => { L.parts = L.parts || []; const x = { type, name }; if (at) x.at = at; if (to) x.to = to; L.parts.push(x); });
  changed('layer'); if (n > 1) toast(LABEL[type] + ' “' + name + '” added in ' + n + ' layers (all compatible masters).', 'ok', 3500);
}
export async function addCornerComponent() {
  const L = activeLayer(); const ns = selNodes().filter(([ci, i]) => L.paths[ci] && L.paths[ci].pts[i]);
  if (!ns.length) { toast('Select one or more corner points first.', 'info'); return; }
  const name = await pickPart('corner'); if (!name) return;
  const n = everyLayer('Add Corner Component', (LL) => { LL.parts = LL.parts || []; for (const at of ns) { if (LL.parts.some((p) => p.type === 'corner' && p.at && p.at[0] === at[0] && p.at[1] === at[1])) continue; LL.parts.push({ type: 'corner', name, at }); } });
  changed('layer'); toast(ns.length + ' corner component(s) “' + name + '” added' + (n > 1 ? ' in ' + n + ' layers (all compatible masters)' : '') + '. Alignment and size: Parts palette on the right.', 'ok', 4500);
}
// zwei benachbarte Punkte eines Pfades (für Kappen und Segmente) in Pfadrichtung
function pairSel() {
  const L = activeLayer(); const ns = selNodes(); if (ns.length !== 2 || ns[0][0] !== ns[1][0]) return null; const P = L.paths[ns[0][0]]; const n = P.pts.length;
  let [a, b] = ns[0][1] < ns[1][1] ? [ns[0], ns[1]] : [ns[1], ns[0]];
  if (P.closed && a[1] === 0 && b[1] === n - 1) [a, b] = [b, a]; // über den Startpunkt hinweg
  return [a, b];
}
export async function addCapComponent() {
  const pr = pairSel(); if (!pr) { toast('Select the two points at the end of a stroke (for example both corners at the bottom of a stem).', 'info', 4500); return; }
  const name = await pickPart('cap'); if (!name) return; addPart('cap', name, pr[0], pr[1]);
}
export async function addSegmentComponent() {
  const pr = pairSel(); if (!pr) { toast('Select the two points at the ends of the segment.', 'info'); return; }
  const name = await pickPart('segment'); if (!name) return; addPart('segment', name, pr[0], pr[1]);
}
export async function addBrush() {
  const L = activeLayer(); const ns = selNodes(); if (!ns.length) { toast('Select an open path (or a point on it) first.', 'info'); return; }
  const ci = ns[0][0]; const P = L.paths[ci]; if (P.closed) toast('Brushes are meant for open paths; it is applied along the whole closed path.', 'warn');
  const name = await pickPart('brush'); if (!name) return; addPart('brush', name, [ci, 0], null);
}
export function removeParts(idx) {
  const L0 = activeLayer(); const ref = idx != null && L0.parts && L0.parts[idx] ? JSON.stringify([L0.parts[idx].type, L0.parts[idx].name, L0.parts[idx].at]) : null;
  everyLayer('Remove Parts', (L) => { if (ref && L.parts) { const j = L.parts.findIndex((p) => JSON.stringify([p.type, p.name, p.at]) === ref); if (j >= 0) L.parts.splice(j, 1); if (!L.parts.length) delete L.parts; return; } if (!L.parts) return; if (idx == null) { const sn = new Set(selNodes().map((x) => x.join(':'))); L.parts = L.parts.filter((p) => !(p.at && sn.has(p.at.join(':')))); } else L.parts.splice(idx, 1); if (!L.parts.length) delete L.parts; });
  changed('layer');
}
// Bauteile fest in die Umrisse übernehmen (wie Glyphs: Decompose Corner Components)
export function decomposeParts(idx) {
  const name = activeGlyphName(); const L0 = activeLayer(); const ref = idx != null && L0.parts && L0.parts[idx] ? JSON.stringify([L0.parts[idx].type, L0.parts[idx].name, L0.parts[idx].at]) : null;
  everyLayer('Decompose Parts', (L, k) => { if (!L.parts || !L.parts.length) return; const j = ref ? L.parts.findIndex((p) => JSON.stringify([p.type, p.name, p.at]) === ref) : -1; if (ref && j < 0) return; const keep = ref ? L.parts.filter((_, i) => i !== j) : []; const only = ref ? [L.parts[j]] : L.parts; const tmp = { ...L, parts: only }; L.paths = applyParts(app.font, name, k, tmp); L.parts = keep; if (!L.parts.length) delete L.parts; });
  changed('layer');
}
function setPartOpt(i, fn) { editLayer('Change Part', (L) => { const P = L.parts && L.parts[i]; if (!P) return; P.raw = P.raw || {}; fn(P); if (!Object.keys(P.raw).length) delete P.raw; }); changed('layer'); }

// ---- Zeichnen in der Bearbeitungsansicht: angewendete Form grau, Marke am Punkt ----
export function drawPartsOverlay(ctx, name, L, T) {
  if (!L || !L.parts || !L.parts.length) return;
  const out = applyParts(app.font, name, activeKey(), L);
  ctx.save(); ctx.beginPath(); for (const P of out) tracePath(ctx, P, T); ctx.fillStyle = 'rgba(110,112,125,0.22)'; ctx.fill('nonzero');
  ctx.strokeStyle = 'rgba(80,84,96,0.55)'; ctx.lineWidth = 1; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '10px system-ui, "Segoe UI", sans-serif'; ctx.textBaseline = 'bottom';
  L.parts.forEach((P) => { const q = P.at && L.paths[P.at[0]] && L.paths[P.at[0]].pts[P.at[1]]; if (!q) return; const s = T(q.a);
    ctx.fillStyle = '#7a4fd0'; ctx.beginPath(); ctx.moveTo(s[0], s[1] - 7); ctx.lineTo(s[0] + 7, s[1]); ctx.lineTo(s[0], s[1] + 7); ctx.lineTo(s[0] - 7, s[1]); ctx.closePath(); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillText(P.name.replace(/^_(corner|cap|segment|brush)\./, ''), s[0] + 8, s[1] - 6); });
  ctx.restore();
}

// ---- Palette „Parts“ in der Seitenleiste ----
export function partsPaletteHTML() {
  const L = activeLayer(); if (!L) return '';
  const ps = L.parts || [];
  const rows = ps.map((P, i) => {
    const raw = P.raw || {}; const sc = raw.scale ? String(Array.isArray(raw.scale) ? raw.scale.join(',') : raw.scale).replace(/[{}()\s]/g, '').split(',').map(Number) : [1, 1];
    const al = +raw.options || 0;
    const where = P.at ? 'path ' + (P.at[0] + 1) + ', point ' + (P.at[1] + 1) + (P.to ? '–' + (P.to[1] + 1) : '') : 'whole path';
    let ctl = '';
    if (P.type === 'corner') ctl = '<span class="partAlign" title="Which side of the corner the part follows">' + [[0, 'L', 'Follow the left side of the corner'], [1, 'R', 'Follow the right side'], [2, 'C', 'Centered between both sides'], [3, '—', 'Unaligned (keep the drawn angle)']].map(([v, l, t]) => '<button data-palign="' + i + ':' + v + '" class="' + (al === v ? 'on' : '') + '" title="' + t + '">' + l + '</button>').join('') + '</span>';
    if (P.type === 'cap') ctl = '<span class="partAlign"><button data-pfit="' + i + '" class="' + ((al & 3) ? 'on' : '') + '" title="Stretch the cap to the width of the stroke">Fit</button></span>';
    const scale = '<span class="tNum sm" title="Scale width (this layer only, so each master can differ)"><input data-pscale="' + i + ':0" value="' + Math.round(sc[0] * 100) + '"><em>%</em></span><span class="tNum sm" title="Scale height"><input data-pscale="' + i + ':1" value="' + Math.round((sc[1] ?? 1) * 100) + '"><em>%</em></span>';
    return '<div class="partRow" data-prow="' + i + '"><div class="partTop"><span class="partType">' + P.type + '</span><button class="linkBtn" data-popen="' + esc(P.name) + '" title="Open the part glyph">' + esc(P.name) + '</button></div><div class="partWhere">' + where + '</div><div class="partCtl">' + ctl + scale + '<button class="pbtn sm" data-pdec="' + i + '" title="Make it part of the outline">Decompose</button><button class="pbtn sm" data-pdel="' + i + '" title="Remove">×</button></div></div>';
  }).join('');
  return (rows || '<div class="lyEmpty">No corner, cap or segment components. Right-click a point to add one.</div>') +
    '<div class="prow"><button class="pbtn" data-cmd="addCorner" title="Add a corner component at the selected point(s)">Corner…</button><button class="pbtn" data-cmd="addCap" title="Add a cap between two selected points">Cap…</button><button class="pbtn" data-cmd="addSegment" title="Replace the segment between two selected points">Segment…</button><button class="pbtn" data-cmd="addBrush" title="Apply a brush along the selected open path">Brush…</button></div>';
}

export function initParts() {
  partsHook.apply = (font, name, key, L) => applyParts(font, name, key, L);
  const sb = document.getElementById('sidebar');
  if (sb) {
    sb.addEventListener('click', (e) => {
      const a = e.target.closest('[data-palign]'); if (a) { const [i, v] = a.dataset.palign.split(':').map(Number); const L0 = activeLayer(); const P0 = L0.parts[i]; const ref = JSON.stringify([P0.type, P0.name, P0.at]);
        everyLayer('Corner Alignment', (L) => { const P = (L.parts || []).find((p) => JSON.stringify([p.type, p.name, p.at]) === ref); if (!P) return; P.raw = P.raw || {}; if (v) P.raw.options = v; else delete P.raw.options; if (!Object.keys(P.raw).length) delete P.raw; }); changed('layer'); return; }
      const f = e.target.closest('[data-pfit]'); if (f) { const i = +f.dataset.pfit; setPartOpt(i, (P) => { if (+P.raw.options & 3) delete P.raw.options; else P.raw.options = 3; }); return; }
      const d = e.target.closest('[data-pdec]'); if (d) { decomposeParts(+d.dataset.pdec); return; }
      const x = e.target.closest('[data-pdel]'); if (x) { removeParts(+x.dataset.pdel); return; }
      const o = e.target.closest('[data-popen]'); if (o) { window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: [o.dataset.popen], newTab: true } })); return; }
      const r = e.target.closest('[data-prow]'); if (r) { const L = activeLayer(); const P = L && L.parts && L.parts[+r.dataset.prow]; if (P && P.at) { app.sel = new Set(['n:' + P.at[0] + ':' + P.at[1]].concat(P.to ? ['n:' + P.to[0] + ':' + P.to[1]] : [])); changed('sel'); } }
    });
    sb.addEventListener('change', (e) => { const s = e.target.dataset && e.target.dataset.pscale; if (!s) return; const [i, ax] = s.split(':').map(Number); const v = parseFloat(e.target.value) / 100; if (!(v > 0)) return;
      setPartOpt(i, (P) => { const cur = P.raw.scale ? String(Array.isArray(P.raw.scale) ? P.raw.scale.join(',') : P.raw.scale).replace(/[{}()\s]/g, '').split(',').map(Number) : [1, 1]; cur[ax] = v; if (cur[0] === 1 && cur[1] === 1) delete P.raw.scale; else P.raw.scale = cur; }); });
  }
  // Kontextmenü am Punkt: Bauteile hinzufügen/entfernen
  hooks.ctx.push((d, ids) => {
    if (d.where === 'font' || !activeGlyphName()) return ids; const L = activeLayer(); const ns = selNodes(); if (!L) return ids;
    const extra = [];
    if (ns.length >= 1) extra.push('addCorner');
    if (ns.length === 2 && ns[0][0] === ns[1][0]) extra.push('addCap', 'addSegment');
    if (ns.length && L.paths[ns[0][0]] && !L.paths[ns[0][0]].closed) extra.push('addBrush');
    const has = L.parts && L.parts.some((p) => p.at && ns.some((n) => n[0] === p.at[0] && n[1] === p.at[1]));
    if (has) extra.push('removeParts', 'decomposeParts');
    else if (L.parts && L.parts.length) extra.push('decomposeParts');
    return extra.length ? ids.concat(['-'], extra) : ids;
  });
  // Punkte einfügen/löschen: Bauteile bleiben am selben Punkt (Zuordnung über die Lage der unveränderten Punkte)
  const prev = hooks.afterLayer;
  hooks.afterLayer = (name, before, after) => { if (prev) prev(name, before, after); remapParts(name, before, after); };
}
function remapParts(name, before, after) {
  if (!before || !after || !before.parts || !before.parts.length) return; const L = activeLayer(); if (!L || !L.parts) return;
  let moved = false;
  const map = (r) => { if (!r) return r; const B = before.paths[r[0]], A = after.paths[r[0]]; if (!B || !A || B.pts.length === A.pts.length) return r; const q = B.pts[r[1]]; if (!q) return r; const j = A.pts.findIndex((x) => x.a[0] === q.a[0] && x.a[1] === q.a[1]); if (j >= 0 && j !== r[1]) { moved = true; return [r[0], j]; } return r; };
  for (const P of L.parts) { P.at = map(P.at); if (P.to) P.to = map(P.to); }
  if (moved) changed('layer');
}

export function registerPartCommands() {
  const E = () => !!activeGlyphName();
  cmd('addCorner', '', 'Add Corner Component…', '', addCornerComponent, { enabled: () => E() && selNodes().length > 0, syn: 'corner component serif _corner' });
  cmd('addCap', '', 'Add Cap Component…', '', addCapComponent, { enabled: () => E() && selNodes().length === 2, syn: 'cap component stroke end _cap' });
  cmd('addSegment', '', 'Add Segment Component…', '', addSegmentComponent, { enabled: () => E() && selNodes().length === 2, syn: 'segment component _segment' });
  cmd('addBrush', '', 'Add Brush…', '', addBrush, { enabled: () => E() && selNodes().length > 0, syn: 'brush stroke _brush' });
  cmd('removeParts', '', 'Remove Corner Component', '', () => removeParts(), { enabled: E });
  cmd('decomposeParts', '', 'Decompose Corner Components', '', () => decomposeParts(), { enabled: () => E() && !!(activeLayer() && activeLayer().parts && activeLayer().parts.length), syn: 'decompose corner cap segment brush' });
}
