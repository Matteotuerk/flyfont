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

function drawGraph(cv, rows) {
  const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height, pad = 22; ctx.clearRect(0, 0, W, H);
  const r = rows.filter((x) => num(x[0]) && num(x[1])).map((x) => [+x[0], +x[1]]).sort((x, y) => x[0] - y[0]);
  ctx.strokeStyle = '#d5e2f6'; ctx.lineWidth = 1; ctx.strokeRect(pad + 0.5, 6.5, W - pad - 7, H - pad - 7);
  if (r.length < 1) return;
  const us = r.map((x) => x[0]), ds = r.map((x) => x[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), d0 = Math.min(...ds), d1 = Math.max(...ds);
  const X = (u) => pad + ((u - u0) / ((u1 - u0) || 1)) * (W - pad - 14) + 3, Y = (d) => H - pad - ((d - d0) / ((d1 - d0) || 1)) * (H - pad - 14) - 3;
  ctx.strokeStyle = '#c4d4ee'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(u0), Y(d0)); ctx.lineTo(X(u1), Y(d1)); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 2; ctx.beginPath(); r.forEach((x, i) => (i ? ctx.lineTo(X(x[0]), Y(x[1])) : ctx.moveTo(X(x[0]), Y(x[1])))); ctx.stroke();
  ctx.fillStyle = '#2f6fdf'; for (const x of r) { ctx.beginPath(); ctx.arc(X(x[0]), Y(x[1]), 3.5, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#5a6f8f'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(String(u0), pad, H - 6); ctx.textAlign = 'right'; ctx.fillText(String(u1) + ' user', W - 6, H - 6);
  ctx.save(); ctx.translate(11, H - pad); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'left'; ctx.fillText(d0 + ' … ' + d1 + ' design', 0, 0); ctx.restore();
}

export async function openAxisMappings(tgt) { /* tgt: Variable-Font-Einstellung (eigene customParams) oder leer = ganze Schrift */
  const p = app.font && app.font.project; if (!p || !(p.axes || []).length) return;
  const rows = p.axes.map((_, a) => rowsFor(p, a, tgt));
  const body = () => '<div class="amWrap">' + p.axes.map((ax, a) => '<div class="amAxis" data-am-axis="' + a + '"><div class="amHead"><b>' + esc(ax.name) + '</b> <em>' + esc(ax.tag) + '</em>' +
    '<button class="pbtn" data-am-add="' + a + '" title="Add point">+ Point</button><button class="pbtn" data-am-masters="' + a + '" title="One point per master (external value → design value)">From Masters</button></div>' +
    '<div class="amRow"><canvas class="amCv" data-am-cv="' + a + '" width="220" height="150"></canvas><div class="amList"><div class="amTh"><span>User</span><span>Design</span><span></span></div>' +
    rows[a].map((r, k) => '<div class="amTr"><input data-am-u="' + a + ':' + k + '" value="' + esc(r[0]) + '" inputmode="decimal"><input data-am-d="' + a + ':' + k + '" value="' + esc(r[1]) + '" inputmode="decimal"><button class="pbtn" data-am-del="' + a + ':' + k + '" title="Remove point">×</button></div>').join('') +
    '</div></div></div>').join('') + '<div class="hint">User values are what apps show on the slider; design values are the master coordinates. Leave an axis with fewer than two points to map it straight.</div></div>';
  const draw = () => document.querySelectorAll('[data-am-cv]').forEach((cv) => drawGraph(cv, rows[+cv.dataset.amCv]));
  const refresh = () => { document.querySelector('#dlgBody').innerHTML = body(); draw(); };
  const pr = dialog(tgt ? 'Axis Mappings – ' + (tgt.name || 'Variable Font') : 'Axis Mappings', body(), [{ label: 'Cancel', value: 'cancel' }, { label: 'Remove Mappings', value: 'remove' }, { label: 'OK', value: 'ok', primary: true }], {
    onInput: (e) => { const t = e.target; const s = t.dataset.amU || t.dataset.amD; if (!s) return; const [a, k] = s.split(':').map(Number); rows[a][k][t.dataset.amU ? 0 : 1] = t.value; draw(); },
  });
  const B = document.querySelector('#dlgBody');
  B.onclick = (e) => { const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.amAdd != null) { const r = rows[+t.dataset.amAdd]; const l = r[r.length - 1] || [0, 0]; r.push([+l[0] + 100, +l[1] + 100]); refresh(); }
    else if (t.dataset.amMasters != null) { rows[+t.dataset.amMasters] = fromMasters(p, +t.dataset.amMasters); refresh(); }
    else if (t.dataset.amDel != null) { const [a, k] = t.dataset.amDel.split(':').map(Number); rows[a].splice(k, 1); refresh(); } };
  draw();
  const res = await pr; B.onclick = null;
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
