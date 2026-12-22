// Ductus – Achsen-Zuordnung (Handbuch E11, E67): externe Koordinate je Master/Export („Axis Location“)
// und Font Info › Axes › Mappings… (Parameter „Axis Mappings“, Nutzer-Wert → Design-Wert, ergibt die avar-Tabelle).
// Eigene Umsetzung nach der Beschreibung im Glyphs-Handbuch.
import { app, changed } from './app.js';
import { dialog } from './main.js';
import { fiRender } from './fontinfo.js';
export { mappingsFromParam } from '../engine/varmodel.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => v !== null && v !== undefined && v !== '' && !isNaN(+v);
const isMulti = (p) => (p.axes || []).length > 1;
const dLoc = (p, o, a) => +(isMulti(p) && o.locs ? o.locs[a] : o.loc);
const amParam = (p) => (p.customParams || []).find((x) => x && x.name === 'Axis Mappings');

export function setExt(o, axisName, v) {
  const e = Object.assign({}, o.ext || {});
  if (String(v).trim() === '' || !num(v)) delete e[axisName]; else e[axisName] = +v;
  if (Object.keys(e).length) o.ext = e; else delete o.ext;
}

// project.axisMappings neu bestimmen: 1. Parameter „Axis Mappings“, 2. externe Werte aller Master, sonst wie beim Öffnen
export function recomputeAxisMappings(p) {
  const axes = p.axes || []; if (!axes.length || (p.masters || []).length < 2) return;
  const cp = amParam(p); const val = cp && !cp.disabled && cp.value && typeof cp.value === 'object' ? cp.value : null;
  const out = (p.axisMappings || []).slice();
  axes.forEach((ax, a) => {
    const m = val && val[ax.tag];
    if (m && typeof m === 'object' && Object.keys(m).length) { out[a] = Object.keys(m).map((u) => [+u, +m[u]]).sort((x, y) => x[0] - y[0]); return; }
    const ms = p.masters;
    if (ms.every((x) => x.ext && num(x.ext[ax.name]))) {
      const mp = new Map(); ms.forEach((x) => mp.set(+x.ext[ax.name], dLoc(p, x, a)));
      (p.instances || []).forEach((it) => { if (it.ext && num(it.ext[ax.name])) mp.set(+it.ext[ax.name], dLoc(p, it, a)); });
      out[a] = [...mp.entries()].sort((x, y) => x[0] - y[0]); return;
    }
    if (val || ms.some((x) => x.ext && num(x.ext[ax.name]))) out[a] = null; /* unvollständig: keine Zuordnung */
  });
  p.axisMappings = out.some((x) => x && x.length) ? out : undefined;
}

// Startzeilen je Achse: Parameter, sonst bisherige Zuordnung, sonst Master (extern bzw. Design-Wert)
function rowsFor(p, a, tgt) {
  const ax = p.axes[a]; const cp = amParam(tgt || p); const m = cp && cp.value && cp.value[ax.tag];
  if (m && typeof m === 'object' && Object.keys(m).length) return Object.keys(m).map((u) => [+u, +m[u]]);
  const cur = p.axisMappings && p.axisMappings[a]; if (cur && cur.length) return cur.map((x) => x.slice());
  return fromMasters(p, a);
}
function fromMasters(p, a) {
  const ax = p.axes[a]; const mp = new Map();
  p.masters.forEach((x) => { const d = dLoc(p, x, a); mp.set(x.ext && num(x.ext[ax.name]) ? +x.ext[ax.name] : d, d); });
  return [...mp.entries()];
}

/* Zeichenbereich je Achse: fest, solange der Dialog offen ist (Ziehen springt nicht) */
function rangeOf(r) {
  const us = r.filter((x) => num(x[0])).map((x) => +x[0]), ds = r.filter((x) => num(x[1])).map((x) => +x[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), d0 = Math.min(...ds), d1 = Math.max(...ds);
  return us.length ? { u0, u1: u1 > u0 ? u1 : u0 + 100, d0: Math.min(d0, u0), d1: Math.max(d1 > d0 ? d1 : d0 + 100, u1) } : { u0: 0, u1: 1000, d0: 0, d1: 1000 };
}
const PAD = 26;
function mapper(cv, R) { const W = cv.width, H = cv.height;
  return { X: (u) => PAD + ((u - R.u0) / ((R.u1 - R.u0) || 1)) * (W - PAD - 12), Y: (d) => H - PAD - ((d - R.d0) / ((R.d1 - R.d0) || 1)) * (H - PAD - 12),
    U: (x) => R.u0 + ((x - PAD) / (W - PAD - 12)) * (R.u1 - R.u0), D: (y) => R.d0 + ((H - PAD - y) / (H - PAD - 12)) * (R.d1 - R.d0) }; }
const sorted = (rows) => rows.map((x, k) => [+x[0], +x[1], k]).filter((x) => num(x[0]) && num(x[1])).sort((x, y) => x[0] - y[0]);
function drawGraph(cv, rows, R, sel) {
  const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H); const M = mapper(cv, R);
  ctx.strokeStyle = '#d5e2f6'; ctx.lineWidth = 1; ctx.strokeRect(PAD + 0.5, 6.5, W - PAD - 7, H - PAD - 7);
  /* Lineare Zuordnung (Diagonale) als Bezug */
  ctx.strokeStyle = '#c4d4ee'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(M.X(R.u0), M.Y(R.u0)); ctx.lineTo(M.X(R.u1), M.Y(R.u1)); ctx.stroke(); ctx.setLineDash([]);
  const r = sorted(rows); if (!r.length) return;
  ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 2; ctx.beginPath(); r.forEach((x, i) => (i ? ctx.lineTo(M.X(x[0]), M.Y(x[1])) : ctx.moveTo(M.X(x[0]), M.Y(x[1])))); ctx.stroke();
  for (const x of r) { const on = x[2] === sel; ctx.beginPath(); ctx.arc(M.X(x[0]), M.Y(x[1]), on ? 6 : 3.5, 0, 7); ctx.fillStyle = on ? '#fff' : '#2f6fdf'; ctx.fill(); if (on) { ctx.lineWidth = 2; ctx.strokeStyle = '#2f6fdf'; ctx.stroke(); } }
  ctx.fillStyle = '#5a6f8f'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(String(R.u0), PAD, H - 8); ctx.textAlign = 'right'; ctx.fillText(R.u1 + ' user', W - 6, H - 8);
  ctx.save(); ctx.translate(12, H - PAD); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'left'; ctx.fillText(R.d0 + ' … ' + R.d1 + ' design', 0, 0); ctx.restore();
}

/* Handbuch „Axis Mappings“: drei Bereiche – Achsenliste, Liste der Kontrollpunkte (links intern/Nutzer, rechts Design),
   grafischer Editor (Klick auf die blaue Linie fügt einen Punkt ein, Punkte hoch/runter ziehen); gewählter Punkt in Liste
   hervorgehoben und im Editor größer; Pfeiltasten verschieben ihn (Umschalt 10, Strg 100); + und − fügen hinzu/entfernen. */
export async function openAxisMappings(tgt) { /* tgt: Variable-Font-Einstellung (eigene customParams) oder leer = ganze Schrift */
  const p = app.font && app.font.project; if (!p || !(p.axes || []).length) return;
  const rows = p.axes.map((_, a) => rowsFor(p, a, tgt));
  const ranges = rows.map((r, a) => rangeOf(r.concat(fromMasters(p, a))));
  let cur = 0; const sel = p.axes.map(() => -1);
  const body = () => '<div class="amWrap"><div class="amAxes">' + p.axes.map((ax, a) => '<button class="amAx' + (a === cur ? ' on' : '') + '" data-am-sel="' + a + '">' + esc(ax.name) + ' <em>' + esc(ax.tag) + '</em></button>').join('') + '</div>' +
    p.axes.map((ax, a) => '<div class="amAxis" data-am-axis="' + a + '"' + (a === cur ? '' : ' hidden') + '><div class="amList"><div class="amTh"><span title="Value the user picks (slider)">User</span><span title="Master coordinate used for interpolation">Design</span></div><div class="amRows">' +
      rows[a].map((r, k) => '<div class="amTr' + (k === sel[a] ? ' sel' : '') + '" data-am-row="' + a + ':' + k + '"><input data-am-u="' + a + ':' + k + '" value="' + esc(r[0]) + '" inputmode="decimal"><input data-am-d="' + a + ':' + k + '" value="' + esc(r[1]) + '" inputmode="decimal"></div>').join('') +
      '</div><div class="amBtns"><button class="pbtn" data-am-add="' + a + '" title="Add point">+</button><button class="pbtn" data-am-del="' + a + '" title="Remove selected point"' + (sel[a] < 0 ? ' disabled' : '') + '>−</button><span class="sp"></span><button class="pbtn" data-am-masters="' + a + '" title="One point per master (external value → design value)">From Masters</button></div></div>' +
      '<canvas class="amCv" data-am-cv="' + a + '" width="260" height="240"></canvas></div>').join('') +
    '</div><div class="hint">User values are what apps show on the slider; design values are the master coordinates. Click the blue line to add a point, drag points up and down, move the selected point with the arrow keys (Shift ×10, Ctrl ×100). Leave an axis with fewer than two points to map it straight.</div>';
  const draw = () => document.querySelectorAll('[data-am-cv]').forEach((cv) => { const a = +cv.dataset.amCv; drawGraph(cv, rows[a], ranges[a], sel[a]); });
  const refresh = () => { document.querySelector('#dlgBody').innerHTML = body(); draw(); };
  const syncRow = (a, k) => { const u = document.querySelector('[data-am-u="' + a + ':' + k + '"]'), d = document.querySelector('[data-am-d="' + a + ':' + k + '"]'); if (u && document.activeElement !== u) u.value = rows[a][k][0]; if (d && document.activeElement !== d) d.value = rows[a][k][1]; };
  const select = (a, k) => { sel[a] = k; document.querySelectorAll('[data-am-axis="' + a + '"] .amTr').forEach((el, i) => el.classList.toggle('sel', i === k)); const del = document.querySelector('[data-am-del="' + a + '"]'); if (del) del.disabled = k < 0; draw(); };
  const pr = dialog(tgt ? 'Axis Mappings – ' + (tgt.name || 'Variable Font') : 'Axis Mappings', body(), [{ label: 'Cancel', value: 'cancel' }, { label: 'Remove Mappings', value: 'remove' }, { label: 'OK', value: 'ok', primary: true }], {
    onInput: (e) => { const t = e.target; const s = t.dataset.amU || t.dataset.amD; if (!s) return; const [a, k] = s.split(':').map(Number); rows[a][k][t.dataset.amU ? 0 : 1] = t.value; draw(); },
  });
  const B = document.querySelector('#dlgBody');
  B.onclick = (e) => { const row = e.target.closest('[data-am-row]'); if (row) { const [a, k] = row.dataset.amRow.split(':').map(Number); select(a, k); return; }
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.amSel != null) { cur = +t.dataset.amSel; refresh(); }
    else if (t.dataset.amAdd != null) { const a = +t.dataset.amAdd; const r = rows[a]; const l = r[r.length - 1] || [0, 0]; r.push([+l[0] + 100, +l[1] + 100]); sel[a] = r.length - 1; refresh(); }
    else if (t.dataset.amMasters != null) { const a = +t.dataset.amMasters; rows[a] = fromMasters(p, a); sel[a] = -1; refresh(); }
    else if (t.dataset.amDel != null) { const a = +t.dataset.amDel; if (sel[a] < 0) return; rows[a].splice(sel[a], 1); sel[a] = Math.min(sel[a], rows[a].length - 1); refresh(); } };
  /* Grafischer Editor */
  let drag = null;
  B.onpointerdown = (e) => { const cv = e.target.closest('[data-am-cv]'); if (!cv) return; e.preventDefault(); const a = +cv.dataset.amCv; const M = mapper(cv, ranges[a]); const rc = cv.getBoundingClientRect();
    const x = (e.clientX - rc.left) * (cv.width / rc.width), y = (e.clientY - rc.top) * (cv.height / rc.height); const r = sorted(rows[a]);
    let hit = null, hd = 8; for (const q of r) { const dd = Math.hypot(M.X(q[0]) - x, M.Y(q[1]) - y); if (dd < hd) { hd = dd; hit = q[2]; } }
    if (hit == null) { /* auf der blauen Linie: neuen Punkt einfügen */
      for (let i = 0; i + 1 < r.length; i++) { const A = r[i], C = r[i + 1]; const ax = M.X(A[0]), ay = M.Y(A[1]), cx = M.X(C[0]), cy = M.Y(C[1]); const L2 = (cx - ax) ** 2 + (cy - ay) ** 2 || 1; const t = Math.max(0, Math.min(1, ((x - ax) * (cx - ax) + (y - ay) * (cy - ay)) / L2));
        if (Math.hypot(ax + t * (cx - ax) - x, ay + t * (cy - ay) - y) < 6) { const u = Math.round(M.U(x)); const d = Math.round(A[1] + ((u - A[0]) / ((C[0] - A[0]) || 1)) * (C[1] - A[1])); rows[a].push([u, d]); hit = rows[a].length - 1; refresh(); break; } }
      if (hit == null) return; }
    select(a, hit); const cv2 = document.querySelector('[data-am-cv="' + a + '"]') || cv; try { cv2.setPointerCapture(e.pointerId); } catch (x) { /* nach Neuaufbau */ } drag = { a, k: hit, cv: cv2 }; };
  B.onpointermove = (e) => { if (!drag) return; const cv = document.querySelector('[data-am-cv="' + drag.a + '"]') || drag.cv; const M = mapper(cv, ranges[drag.a]); const rc = cv.getBoundingClientRect();
    const y = (e.clientY - rc.top) * (cv.height / rc.height); const R = ranges[drag.a]; rows[drag.a][drag.k][1] = Math.round(Math.max(R.d0, Math.min(R.d1, M.D(y)))); syncRow(drag.a, drag.k); draw(); };
  B.onpointerup = () => { drag = null; };
  const key = (e) => { if (document.querySelector('#dialog').hidden || !e.key.startsWith('Arrow')) return; const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const a = cur, k = sel[a]; if (k < 0 || !rows[a][k]) return; e.preventDefault(); e.stopPropagation(); const st = e.ctrlKey || e.metaKey ? 100 : e.shiftKey ? 10 : 1;
    const i = e.key === 'ArrowUp' || e.key === 'ArrowDown' ? 1 : 0; const sg = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : -1; rows[a][k][i] = +rows[a][k][i] + sg * st; syncRow(a, k); draw(); };
  document.addEventListener('keydown', key, true);
  draw();
  const res = await pr; B.onclick = null; B.onpointerdown = B.onpointermove = B.onpointerup = null; document.removeEventListener('keydown', key, true);
  if (res !== 'ok' && res !== 'remove') return;
  const own = tgt || p; own.customParams = (own.customParams || []).filter((x) => !(x && x.name === 'Axis Mappings'));
  if (res === 'ok') {
    const v = {}; p.axes.forEach((ax, a) => { const r = rows[a].filter((x) => num(x[0]) && num(x[1])); if (r.length >= 2) { v[ax.tag] = {}; r.sort((x, y) => x[0] - y[0]).forEach(([u, d]) => { v[ax.tag][String(+u)] = +d; }); } });
    if (Object.keys(v).length) own.customParams.push({ name: 'Axis Mappings', value: v });
  }
  if (tgt) { changed && changed(); fiRender(); return; }
  if (res === 'remove') p.axisMappings = undefined;
  recomputeAxisMappings(p);
  changed && changed(); fiRender();
}

export function initAxisMap() {
  document.addEventListener('click', (e) => { if (!e.target.closest) return; if (e.target.closest('#fiAxMap')) { e.preventDefault(); openAxisMappings(); return; } const b = e.target.closest('[data-vfmap]'); if (b) { e.preventDefault(); const v = (app.font.project.vfSettings || [])[+b.dataset.vfmap]; if (v) openAxisMappings(v); } });
  window.__ffAM = { openAxisMappings, recomputeAxisMappings, setExt };
}
