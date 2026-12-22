// Ductus – Komponenten-Extras wie im Glyphs-3-Info-Feld und in der Seitenleiste:
// Schrägstellung (slant), Bezugspunkt 3×3 mit Position/Größe der Komponente, Kästchen Mask und Reverse.
import { app, activeLayer, editLayer, editFont, toast, hooks, cmd, cmdById } from './app.js';
import { compAnchors } from './compview.js';
import { hostAnchors, attachTo } from './anchors.js';
import { compMatrix, transformPath, pathsBounds } from './model.js';
import { dialog } from './main.js';
import { takeMenuAlt } from './fontpal.js';
import { scaleCompHooks, evApi } from './editview.js';
if (typeof window !== 'undefined') window.__ffUi = () => evApi.uiState();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => String(Math.round(n * 100) / 100);
const isEdit = () => { const t = app.tabs[app.tab]; return t && t.type !== 'font'; };
const selComps = () => { const L = activeLayer(); if (!L) return []; return [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]).filter((i) => L.components[i]); };
const origin = () => app.settings.ibOrigin ?? 6; // 0 = oben links … 8 = unten rechts
function compBounds(c) {
  const f = app.font; const sub = f.smartPaths(c, f.masterOfKey(c.ref, app.master)) || f.flatPaths(c.ref, app.master);
  return pathsBounds(sub.map((P) => transformPath(P, compMatrix(c))));
}
/* Smart-Eigenschaft „Width“/„Height“ so setzen, dass die Komponente die Größe num bekommt (linear zwischen den Polen); false = keine solche Eigenschaft */
export function solveSmartDim(c, dimW, num) {
  const sg = app.font.glyph(c.ref); const ax = ((sg && sg.extra && sg.extra.smartAxes) || []).find((a) => a.name === (dimW ? 'Width' : 'Height') || a.name.toLowerCase() === (dimW ? 'width' : 'height')); if (!ax) return false;
  const dim = (v) => { const bb = compBounds({ ...c, piece: { ...(c.piece || {}), [ax.name]: v } }); return bb ? (dimW ? bb.xMax - bb.xMin : bb.yMax - bb.yMin) : null; };
  const d0 = dim(+ax.bottom), d1 = dim(+ax.top); if (d0 == null || d1 == null || Math.abs(d1 - d0) < 0.01) return false;
  let v = +ax.bottom + (num - d0) / (d1 - d0) * (+ax.top - +ax.bottom);
  c.piece = { ...(c.piece || {}), [ax.name]: Math.round(v * 100) / 100 }; return true;
}
/* Handbuch „Width & Height Properties“: Bounding-Box-Ziehen an einer Smart-Komponente ändert Width/Height statt zu skalieren; ohne beide Eigenschaften geht es nicht */
scaleCompHooks.push((c, sx, sy, Sf) => {
  const sg = app.font.glyph(c.ref); const axes = (sg && sg.extra && sg.extra.smartAxes) || []; if (!axes.length) return false;
  const hasW = axes.some((a) => /^width$/i.test(a.name)), hasH = axes.some((a) => /^height$/i.test(a.name)); if (!hasW && !hasH) return true;
  const b = compBounds(c); if (!b) return true; const p0 = Sf([b.xMin, b.yMin]), p1 = Sf([b.xMax, b.yMax]);
  if (hasW && Math.abs(sx - 1) > 1e-6) solveSmartDim(c, true, Math.abs(p1[0] - p0[0]));
  if (hasH && Math.abs(sy - 1) > 1e-6) solveSmartDim(c, false, Math.abs(p1[1] - p0[1]));
  const b2 = compBounds(c); if (b2) { const tx = hasW && Math.abs(sx - 1) > 1e-6 ? Math.min(p0[0], p1[0]) : b.xMin, ty = hasH && Math.abs(sy - 1) > 1e-6 ? Math.min(p0[1], p1[1]) : b.yMin;
    /* die feste Seite bleibt stehen */ const fixR = sx > 0 && Math.abs(Sf([b.xMax, 0])[0] - b.xMax) < 1e-6 && Math.abs(sx - 1) > 1e-6, fixT = sy > 0 && Math.abs(Sf([0, b.yMax])[1] - b.yMax) < 1e-6 && Math.abs(sy - 1) > 1e-6;
    c.x = Math.round((+c.x || 0) + (fixR ? b.xMax - b2.xMax : tx - b2.xMin)); c.y = Math.round((+c.y || 0) + (fixT ? b.yMax - b2.yMax : ty - b2.yMin)); }
  return true;
});
const refOf = (b, o) => [b.xMin + (b.xMax - b.xMin) * (o % 3) / 2, b.yMax - (b.yMax - b.yMin) * Math.floor(o / 3) / 2];

// Zusatz für das Info-Feld bei genau einer gewählten Komponente: Schrägstellung, dann Bezugspunkt + X/Y/W/H
export function compInfoExtra(c, f) {
  const sl = c.slant ? +c.slant[0] || 0 : 0;
  let h = f('ib_cslant', '⫽', fmt(sl) + '°', { title: 'Slant in degrees (positive leans to the right)' });
  { // wie Glyphs: gibt es mehrere passende Anker (top, top_viet, top_2 …), wählt ein Menü im Info-Feld den Anker
    const L = activeLayer(), k = selComps()[0]; const own = compAnchors(c, app.master).filter((a) => a.name[0] === '_').map((a) => a.name.slice(1));
    const hosts = k == null ? [] : hostAnchors(L, k).filter((a) => own.some((o) => a.name === o || a.name.startsWith(o + '_'))); const cur = c.anchor || own.find((o) => hosts.some((a) => a.name === o)) || '';
    if (hosts.length > 1) h += '<label class="ib-f wide" title="Anchor the component is attached to"><span>⚓</span><select id="ib_canchor">' + [...new Set(hosts.map((a) => a.name))].map((n) => '<option' + (n === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label>'; }
  { const sg = app.font.glyph(c.ref); const sa = (sg && sg.extra && sg.extra.smartAxes) || []; if (sa.length) h += '<button type="button" class="ib-smart" data-ibsmart title="Smart component: ' + esc(sa.map((a) => a.name).join(', ')) + ' – click for the sliders' + (sa.some((a) => /^(width|height)$/i.test(a.name)) ? '. W/H below change the Width/Height property' : '') + '">Smart</button>'; }
  const b = compBounds(c); if (!b) return h;
  const o = origin(); const r = refOf(b, o);
  h += '<div class="ib-refrow"><span class="ib-ref" title="Reference point for X/Y and for W/H of the component">' + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => '<button data-ibo="' + i + '" class="' + (i === o ? 'on' : '') + '"></button>').join('') + '</span><span>Position and size</span></div>' +
    f('ib_cbx', 'X', fmt(r[0]), { title: 'Position of the reference point (moves the component)' }) + f('ib_cby', 'Y', fmt(r[1]), { title: 'Position of the reference point (moves the component)' }) +
    f('ib_cbw', 'W', fmt(b.xMax - b.xMin), { title: 'Width of the component (scales it around the reference point)' }) + f('ib_cbh', 'H', fmt(b.yMax - b.yMin), { title: 'Height of the component (scales it around the reference point)' });
  return h;
}
// Eingaben aus diesen Feldern; true = erledigt
export function compInfoChange(id, v) {
  if (id === 'ib_canchor') { attachTo(v); return true; }
  if (!/^ib_c(slant|bx|by|bw|bh)$/.test(id)) return false;
  const k = selComps()[0]; if (k == null) return true;
  const num = parseFloat(String(v).replace(',', '.').replace(/[%°]/g, '')); if (isNaN(num)) { toast('Please enter a number.', 'warn'); return true; }
  const key = id.slice(4);
  if (key === 'slant') {
    if (Math.abs(num) >= 89) { toast('Slant must be between −89° and 89°.', 'warn'); return true; }
    editLayer('Slant Component', (L) => { const c = L.components[k]; const y = c.slant ? +c.slant[1] || 0 : 0; if (num || y) c.slant = [num, y]; else delete c.slant; });
    return true;
  }
  editLayer(key === 'bx' || key === 'by' ? 'Move Component' : 'Scale Component', (L) => {
    const c = L.components[k]; const b = compBounds(c); if (!b) return; const o = origin(); const r = refOf(b, o);
    if (key === 'bx') c.x = Math.round(((+c.x || 0) + num - r[0]) * 100) / 100;
    else if (key === 'by') c.y = Math.round(((+c.y || 0) + num - r[1]) * 100) / 100;
    else {
      const cur = key === 'bw' ? b.xMax - b.xMin : b.yMax - b.yMin; if (cur < 0.01 || num === 0) return; const fct = num / cur;
      { // Smart-Komponente mit Eigenschaft Width/Height: Wert so setzen, dass die Größe passt (wie Glyphs beim Bounding-Box-Ziehen)
        const sg = app.font.glyph(c.ref); const ax = ((sg && sg.extra && sg.extra.smartAxes) || []).find((a) => a.name.toLowerCase() === (key === 'bw' ? 'width' : 'height'));
        if (ax) { const dim = (v) => { const bb = compBounds({ ...c, piece: { ...(c.piece || {}), [ax.name]: v } }); return bb ? (key === 'bw' ? bb.xMax - bb.xMin : bb.yMax - bb.yMin) : null; };
          const d0 = dim(+ax.bottom), d1 = dim(+ax.top); if (d0 != null && d1 != null && Math.abs(d1 - d0) > 0.01) { const v = +ax.bottom + (num - d0) / (d1 - d0) * (+ax.top - +ax.bottom); c.piece = { ...(c.piece || {}), [ax.name]: Math.round(v * 100) / 100 }; const b2 = compBounds(c); const r2 = refOf(b2, o); c.x = Math.round(((+c.x || 0) + r[0] - r2[0]) * 100) / 100; c.y = Math.round(((+c.y || 0) + r[1] - r2[1]) * 100) / 100; return; } } }
      if (c.sx == null) { c.sx = 1; c.sy = 1; }
      /* gedrehte Komponente: die sichtbare Breite/Höhe gehört zur Achse, die nach dem Drehen waagrecht/senkrecht liegt (90° → W ändert sy) */
      { const a = (+c.angle || 0) * Math.PI / 180; const swap = Math.abs(Math.sin(a)) > Math.abs(Math.cos(a)); const ax = (key === 'bw') !== swap ? 'sx' : 'sy';
        let f2 = fct; for (let it = 0; it < 8; it++) { c[ax] = Math.round(c[ax] * f2 * 100000) / 100000; const bb = compBounds(c); if (!bb) break; const now = key === 'bw' ? bb.xMax - bb.xMin : bb.yMax - bb.yMin; if (Math.abs(now - num) < 0.05 || now < 0.01) break; f2 = num / now; } }
      if (c.sx === 1 && c.sy === 1) { delete c.sx; delete c.sy; }
      const b2 = compBounds(c); const r2 = refOf(b2, o); c.x = Math.round(((+c.x || 0) + r[0] - r2[0]) * 100) / 100; c.y = Math.round(((+c.y || 0) + r[1] - r2[1]) * 100) / 100; // Bezugspunkt bleibt stehen
    }
  });
  return true;
}

// Seitenleiste „Component“: Mask und Reverse (wie Glyphs 3)
function compPalette(pal) {
  if (!isEdit()) return ''; const ks = selComps(); if (!ks.length) return ''; const L = activeLayer();
  const all = (k) => ks.every((i) => L.components[i].attr && +L.components[i].attr[k] === 1);
  const chk = (k, label, tip) => '<label class="chk" title="' + esc(tip) + '"><input type="checkbox" data-cattr="' + k + '"' + (all(k) ? ' checked' : '') + '> ' + label + '</label>';
  return pal('component', 'Component', '<div class="prow">' + chk('mask', 'Mask', 'The component cuts its shape out of the other shapes of this glyph') + chk('reverse', 'Reverse', 'Reverse the path direction of the component (e.g. to punch a counter)') + '</div>');
}
function onSidebar(e) {
  const t = e.target; if (e.type !== 'change' || !t.dataset || !t.dataset.cattr) return; const key = t.dataset.cattr; const on = t.checked; const ks = selComps(); if (!ks.length) return;
  editLayer(key === 'mask' ? 'Mask Component' : 'Reverse Component', (L) => { for (const k of ks) { const c = L.components[k]; if (on) c.attr = { ...(c.attr || {}), [key]: 1 }; else if (c.attr) { delete c.attr[key]; if (!Object.keys(c.attr).length) delete c.attr; } } });
  toast(key === 'mask' ? (on ? 'Mask on: the component cuts out of the other shapes.' : 'Mask off.') : (on ? 'Reverse on: path direction of the component is reversed.' : 'Reverse off.'), 'ok');
}
// Komponentenname im Info-Feld: Suchliste mit Vorschau und Unicode (Auswahl tauscht die Komponente)
let pop = null, hits = [], hi = -1;
function glyphSVG(name) {
  const f = app.font; const P = f.flatPaths(name, app.master); const b = pathsBounds(P); if (!b) return '<svg width="28" height="28"></svg>';
  const s = 24 / Math.max(b.xMax - b.xMin, b.yMax - b.yMin, 1); const ox = 14 - (b.xMin + b.xMax) / 2 * s, oy = 14 + (b.yMin + b.yMax) / 2 * s; const m = (p) => (p[0] * s + ox).toFixed(1) + ' ' + (oy - p[1] * s).toFixed(1);
  let d = ''; for (const Q of P) { const q = Q.pts; if (!q.length) continue; d += 'M' + m(q[0].a); for (let i = 1; i <= q.length; i++) { if (i === q.length && !Q.closed) break; const a = q[i - 1], c = q[i % q.length]; d += 'C' + m(a.r) + ' ' + m(c.l) + ' ' + m(c.a); } if (Q.closed) d += 'Z'; }
  return '<svg width="28" height="28" viewBox="0 0 28 28"><path d="' + d + '" fill="#2b3a5c"/></svg>';
}
function closePop() { if (pop) pop.hidden = true; hits = []; hi = -1; }
function openPop(inp) {
  if (!pop) { pop = document.createElement('div'); pop.id = 'compPick'; pop.className = 'compPick'; document.body.appendChild(pop);
    pop.addEventListener('mousedown', (e) => { const it = e.target.closest('[data-cp]'); if (!it) return; e.preventDefault(); pick(+it.dataset.cp); }); }
  const q = inp.value.trim().toLowerCase(); const cur = app.tabs[app.tab]; const self = cur && cur.text ? cur.text[cur.active] : null;
  const all = app.font.glyphs.filter((g) => g.name !== self);
  const score = (g) => { const n = g.name.toLowerCase(); return !q ? 1 : n === q ? 4 : n.startsWith(q) ? 3 : n.includes(q) ? 2 : 0; };
  hits = all.map((g) => [g, score(g)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || a[0].name.length - b[0].name.length).slice(0, 30).map((x) => x[0]);
  hi = hits.length ? 0 : -1;
  pop.innerHTML = hits.length ? hits.map((g, i) => '<div class="cpRow' + (i === hi ? ' on' : '') + '" data-cp="' + i + '">' + glyphSVG(g.name) + '<span class="cpN">' + esc(g.name) + '</span><span class="cpU">' + (g.unicode != null ? g.unicode.toString(16).toUpperCase().padStart(4, '0') : '') + '</span></div>').join('') : '<div class="cpEmpty">No glyph found</div>';
  const r = inp.getBoundingClientRect(); pop.style.left = r.left + 'px'; pop.style.width = Math.max(220, r.width) + 'px';
  pop.hidden = false; const h = pop.offsetHeight; pop.style.top = (r.top - h - 4 > 8 ? r.top - h - 4 : r.bottom + 4) + 'px';
}
function mark() { if (!pop) return; pop.querySelectorAll('.cpRow').forEach((el, i) => el.classList.toggle('on', i === hi)); const el = pop.querySelector('.cpRow.on'); if (el) el.scrollIntoView({ block: 'nearest' }); }
function pick(i) { const g = hits[i]; const inp = document.getElementById('ib_cref'); closePop(); if (!g || !inp) return; inp.value = g.name; inp.dispatchEvent(new Event('change', { bubbles: true })); }

let init = false;
export function initCompAttr() {
  hooks.palettes.push(compPalette);
  /* Handbuch B132: in der Übersicht wirkt Add Component auf alle gewählten Glyphen */
  const fsel = () => { const t = app.tabs[app.tab]; return t && t.type === 'font' ? [...app.fontSel].filter((n) => app.font.glyph(n)) : null; };
  const ac = cmdById.get('addComponent'); const en0 = ac && ac.enabled;
  if (ac) { ac.run = () => addComponentPicker(takeMenuAlt(), fsel()); /* Alt-Klick im Menü = alle Master (wie Glyphs ⌥) */ ac.enabled = () => !!(fsel() || []).length || (!en0 || en0()); }
  cmd('addComponentAll', '', 'Add Component in all Masters', 'Ctrl+Alt+Shift+C', /* Handbuch: Add Component * = ⌘⇧C, mit ⌥ alle Master → Strg+Alt+Umschalt+C */ () => addComponentPicker(true, fsel()), { enabled: ac && ac.enabled, syn: 'component all masters' });
  if (init) return; init = true;
  const sb = document.getElementById('sidebar'); if (sb) sb.addEventListener('change', onSidebar);
  document.addEventListener('focusin', (e) => { if (e.target.id === 'ib_cref') { e.target.select(); openPop(e.target); } });
  document.addEventListener('input', (e) => { if (e.target.id === 'ib_cref') openPop(e.target); });
  document.addEventListener('focusout', (e) => { if (e.target.id === 'ib_cref') setTimeout(closePop, 120); });
  document.addEventListener('keydown', (e) => {
    if (e.target.id !== 'ib_cref' || !pop || pop.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); if (hits.length) { hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; mark(); } }
    else if (e.key === 'Enter' && hi >= 0 && hits[hi] && e.target.value.trim() !== hits[hi].name && !app.font.glyph(e.target.value.trim())) { e.target.value = hits[hi].name; closePop(); }
    else if (e.key === 'Escape') { e.stopPropagation(); closePop(); }
  }, true);
}

// Glyph › Add Component (Strg+Umschalt+C) wie Glyphs: Suchfeld mit Trefferliste (Vorschau, Unicode), auch ein Zeichen eintippen (ü)
function anchorHost(L, nm, m = app.master) {
  const a = L.anchors.find((b) => b.name === nm); if (a) return a;
  for (let j = L.components.length - 1; j >= 0; j--) { const h = compAnchors(L.components[j], m).find((b) => b.name === nm); if (h) return h; }
  return null;
}
export async function addComponentPicker(allMasters = false, targets = null) {
  const t = app.tabs[app.tab]; const multi = targets && targets.length ? targets : null; const self = multi ? null : t && t.text ? t.text[t.active] : null; if (!multi && (!self || !app.font.glyph(self))) return;
  let list = [], hi = 0;
  let picked = new Set(); /* Handbuch: wie der Glyphen-Picker – Umschalt-Klick = Bereich, Strg-Klick = einzeln; Leerzeichen = alle Begriffe müssen passen */
  const find = (q) => { q = q.trim(); const byChar = [...q].length === 1 ? app.font.glyphForChar(q) : null; const ql = q.toLowerCase(); const terms = ql.split(/\s+/).filter(Boolean);
    const sc = (g) => { const n = g.name.toLowerCase(); if (g.name === byChar) return 5; if (!ql) return 1; if (terms.length > 1) return terms.every((t) => n.includes(t) || (g.unicode != null && g.unicode.toString(16).padStart(4, '0').includes(t))) ? 2 : 0; return n === ql ? 4 : n.startsWith(ql) ? 3 : n.includes(ql) || (g.unicode != null && /^[0-9a-f]{4,6}$/.test(ql) && g.unicode.toString(16).padStart(4, '0') === ql) ? 2 : 0; };
    return app.font.glyphs.filter((g) => g.name !== self && !(multi && multi.length === 1 && multi[0] === g.name)).map((g) => [g, sc(g)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || a[0].name.length - b[0].name.length).slice(0, 40).map((x) => x[0]); };
  const render = () => { const box = document.getElementById('acList'); if (!box) return; box.innerHTML = list.length ? list.map((g, i) => '<div class="cpRow' + (i === hi || picked.has(i) ? ' on' : '') + '" data-ac="' + i + '">' + glyphSVG(g.name) + '<span class="cpN">' + esc(g.name) + '</span><span class="cpU">' + (g.unicode != null ? g.unicode.toString(16).toUpperCase().padStart(4, '0') : '') + '</span></div>').join('') : '<div class="cpEmpty">No glyph found</div>'; const on = box.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' }); };
  list = find(''); hi = 0;
  const onKey = (e) => { if (e.target.id !== 'acSearch') return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); if (list.length) { hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length; render(); } } };
  const onClick = (e) => { const r = e.target.closest && e.target.closest('[data-ac]'); if (!r) return; const i = +r.dataset.ac;
    if (e.shiftKey) { const a = Math.min(hi, i), b = Math.max(hi, i); picked = new Set(); for (let k = a; k <= b; k++) picked.add(k); } else if (e.ctrlKey || e.metaKey) { if (!picked.size) picked.add(hi); if (picked.has(i)) picked.delete(i); else picked.add(i); hi = i; } else { picked = new Set(); hi = i; }
    render(); if (e.detail >= 2) { const okb = [...document.querySelectorAll('#dlgBtns [data-i]')].pop(); if (okb) okb.click(); } };
  document.addEventListener('keydown', onKey, true); document.addEventListener('click', onClick);
  setTimeout(() => { render(); const s = document.getElementById('acSearch'); if (s) s.focus(); }, 0);
  const r = await dialog('Add Component', '<input type="text" id="acSearch" placeholder="Glyph name or character, e.g. dieresiscomb or ü" spellcheck="false"><div class="compPick acList" id="acList"></div><div class="hint">With matching anchors (top / _top) the component is placed on them.</div>', [{ label: 'Cancel' }, { label: 'Add', primary: true, value: 'ok' }],
    { onInput: (e) => { if (e.target.id === 'acSearch') { list = find(e.target.value); hi = 0; picked = new Set(); render(); } } });
  document.removeEventListener('keydown', onKey, true); document.removeEventListener('click', onClick);
  if (r !== 'ok' || !list[hi]) return; const refs = (picked.size ? [...picked].sort((a, b) => a - b) : [hi]).map((k) => list[k] && list[k].name).filter(Boolean);
  for (const ref of refs) addOneComponent(ref, allMasters, multi, self);
}
function addOneComponent(ref, allMasters, multi, self) {
  const put = (L, m) => {
    const C = app.font.layer(ref, m); let x = 0, y = 0; if (!C) return;
    for (const a of C.anchors) if (a.name[0] === '_') { const h = anchorHost(L, a.name.slice(1), m); if (h) { x = h.x - a.x; y = h.y - a.y; break; } }
    L.components.push({ ref, x: Math.round(x), y: Math.round(y) }); if (!L.paths.length && L.components.length === 1) L.width = C.width;
  };
  if (multi) { let n = 0;
    editFont('Add Component', (f) => { for (const nm of multi) { if (nm === ref) continue; const g = f.glyph(nm); if (!g) continue; for (const m of allMasters ? f.masters : [app.master]) if (g.layers[m]) { put(g.layers[m], m); n++; } } });
    toast('Component “' + ref + '” added to ' + multi.filter((x) => x !== ref).length + ' glyph(s)' + (allMasters ? ' in all masters.' : '.'), 'ok'); return; }
  if (allMasters) { // wie Glyphs mit Alt: in allen Mastern (Strg+Alt+Umschalt+C)
    editFont('Add Component', (f) => { const g = f.glyph(self); for (const m of f.masters) if (g.layers[m]) put(g.layers[m], m); });
  } else editLayer('Add Component', (L) => put(L, app.master));
  { const L = activeLayer(); app.sel.clear(); app.sel.add('k:' + (L.components.length - 1)); }
  toast('Component “' + ref + '” added' + (allMasters ? ' in all masters.' : '.'), 'ok');
}
