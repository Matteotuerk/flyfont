// Ductus – Glyph › Auto Spacing… (Arbeitsweise wie der bekannte Letterspacer, eigene Umsetzung):
// Für jede Seite wird der Weißraum zwischen Umriss und Zeichenkante in einer Messzone gemessen (Zone = Höhe der
// Bezugsglyphe der Regel, plus Overshoot). Buchten zählen nur bis „Depth“ (% der x-Höhe). Der Abstand wird so gewählt,
// dass die Weißraum-Fläche pro Höhe dem Wert „Area“ × Faktor der Regel entspricht. Metrikschlüssel haben Vorrang.
import { app, cmd, editFont, toast, curTab, activeGlyphName, saveSettings, changed } from './app.js';
import { dialog } from './main.js';
import { profiles } from '../engine/autospace.js';
import { glyphInfo } from '../engine/names.js';
import { applyMetricValue, applyMetricInput, shownKey } from './editview.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => app.font.project; const upmF = () => (+P().upm || 1000) / 1000;
// Regeln: welche Glyphen (Kategorie/Fall), Faktor, Bezugsglyphe (bestimmt die Messzone)
export const DEFAULT_RULES = [
  { id: 'upper', label: 'Uppercase', factor: 1.25, ref: 'H' },
  { id: 'lower', label: 'Lowercase', factor: 1, ref: 'x' },
  { id: 'sc', label: 'Small caps', factor: 1.1, ref: 'h.sc' },
  { id: 'num', label: 'Figures', factor: 1.2, ref: 'zero' },
  { id: 'punct', label: 'Punctuation', factor: 1.4, ref: 'x' },
  { id: 'other', label: 'Other', factor: 1, ref: 'x' },
];
export function asOpts() { const s = app.settings.autospace || {}; return { area: s.area ?? null, depth: s.depth ?? 15, over: s.over ?? 0, rules: DEFAULT_RULES.map((r) => ({ ...r, ...((s.rules || {})[r.id] || {}) })) }; }
export function ruleOf(name, rules) {
  const i = glyphInfo(name); const id = /\.(sc|smcp|c2sc)$/.test(name) ? 'sc' : i.category === 'Number' ? 'num' : i.category === 'Punctuation' ? 'punct' : i.category === 'Letter' && i.case === 'upper' ? 'upper' : i.category === 'Letter' ? 'lower' : 'other';
  return rules.find((r) => r.id === id);
}
const bboxY = (paths) => { let y0 = Infinity, y1 = -Infinity; for (const Q of paths) for (const p of Q.pts) { y0 = Math.min(y0, p.a[1]); y1 = Math.max(y1, p.a[1]); } return isFinite(y0) ? [y0, y1] : null; };
export function zoneFor(name, rule, master, over) {
  const f = app.font; const ref = rule && rule.ref && f.glyph(rule.ref) ? rule.ref : null;
  let z = ref ? bboxY(f.flatPaths(ref, master)) : null;
  if (!z) { const xh = +((P().masters.find((m) => m.name === master) || {}).xHeight ?? P().xHeight ?? 500); z = rule && rule.id === 'upper' || rule && rule.id === 'num' ? [0, +((P().masters.find((m) => m.name === master) || {}).capHeight ?? P().capHeight ?? 700)] : [0, xh]; }
  const h = z[1] - z[0]; return [z[0] - (h * over) / 100, z[1] + (h * over) / 100];
}
const xhOf = (master) => +((P().masters.find((m) => m.name === master) || {}).xHeight ?? P().xHeight ?? 500);
// Messung einer Glyphe: Weißraum innen je Seite (Fläche), Zonen-Kanten, Profil für die Vorschau
export function measure(name, master, o) {
  const f = app.font; const paths = f.flatPaths(name, master).filter((Q) => Q.closed !== false && Q.pts.length > 1); const b = f.bounds(name, master);
  if (!paths.length || !b) return null; const rule = ruleOf(name, o.rules); const zone = zoneFor(name, rule, master, o.over); const step = 4;
  const rows = profiles(paths, zone[0], zone[1], step); const fill = rows.filter(Boolean); if (!fill.length) return null;
  const depth = (xhOf(master) * o.depth) / 100; const eL = Math.min(...fill.map((r) => r[0])), eR = Math.max(...fill.map((r) => r[1]));
  let aL = 0, aR = 0; for (const r of rows) { aL += (r ? Math.min(r[0] - eL, depth) : depth) * step; aR += (r ? Math.min(eR - r[1], depth) : depth) * step; }
  return { rule, zone, rows, step, depth, eL, eR, aL, aR, H: zone[1] - zone[0], xMin: b.xMin, xMax: b.xMax };
}
// neue Seitenabstände: Fläche pro Seite = Area/10 × Faktor × Höhe (bei UPM 1000), innen gemessener Weißraum abgezogen
export function propose(name, master, o) {
  const m = measure(name, master, o); if (!m || o.area == null) return null; const t = (o.area / 10) * (m.rule ? m.rule.factor : 1) * upmF() * m.H;
  const sbL = (t - m.aL) / m.H, sbR = (t - m.aR) / m.H;
  return { m, lsb: Math.round(sbL - (m.eL - m.xMin)), rsb: Math.round(sbR - (m.xMax - m.eR)) };
}
// Area aus einer Glyphe ableiten, deren Abstände schon gut sind (Standard: Bezugsglyphe der Kleinbuchstaben)
export function calibrate(name, master, o) {
  const m = measure(name, master, o); if (!m) return null; const L = app.font.layer(name, master);
  const sbL = m.xMin + (m.eL - m.xMin), sbR = L.width - m.xMax + (m.xMax - m.eR);
  const w = ((sbL * m.H + m.aL) + (sbR * m.H + m.aR)) / 2 / m.H; return Math.round((w * 10) / ((m.rule ? m.rule.factor : 1) * upmF()));
}
export function runAutoSpace(names, o, all) {
  const res = []; const ms = all ? app.font.masters : [app.master];
  editFont('Auto Spacing', (f) => {
    for (const M of ms) for (const n of names) {
      const r = propose(n, M, o); if (!r) continue; const kL = shownKey(f, n, M, 'lsb'), kR = shownKey(f, n, M, 'rsb');
      if (!kL) applyMetricValue(f, n, M, 'lsb', r.lsb); if (!kR) applyMetricValue(f, n, M, 'rsb', r.rsb);
      res.push({ n, M, lsb: kL ? null : r.lsb, rsb: kR ? null : r.rsb });
    }
    // Glyphen mit Metrikschlüssel danach neu ausrechnen (Schlüssel haben Vorrang)
    for (const M of ms) for (const n of names) for (const k of ['lsb', 'rsb']) { const key = shownKey(f, n, M, k); if (key) applyMetricInput(f, n, M, k, key); }
  });
  changed('font'); return res;
}

// ---------- Fenster ----------
function drawPreview(cv, name, o) {
  const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const r = name && propose(name, app.master, o); const m = r ? r.m : name && measure(name, app.master, o); if (!m) { ctx.fillStyle = '#7a8aa6'; ctx.font = '12px system-ui'; ctx.fillText(name ? 'Nothing to measure in “' + name + '”' : 'No glyph', 12, 22); return; }
  const f = app.font; const L = f.layer(name, app.master); const lsb = r ? r.lsb : m.xMin, rsb = r ? r.rsb : L.width - m.xMax;
  const x0 = m.xMin - lsb, x1 = m.xMax + rsb; const p = P(); const yTop = Math.max(m.zone[1], +p.ascender || 800), yBot = Math.min(m.zone[0], +p.descender || -200);
  const s = Math.min((W - 30) / (x1 - x0 || 1), (H - 20) / (yTop - yBot)); const ox = (W - (x1 - x0) * s) / 2 - x0 * s, oy = 10 + yTop * s; const T = (x, y) => [ox + x * s, oy - y * s];
  // Messzone
  let a = T(x0, m.zone[1]), b = T(x1, m.zone[0]); ctx.fillStyle = 'rgba(47,111,223,0.06)'; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  // Weißraum innen (bis Depth) links und rechts
  ctx.fillStyle = 'rgba(47,111,223,0.28)';
  m.rows.forEach((row, i) => { const y = m.zone[0] + i * m.step; const dl = row ? Math.min(row[0] - m.eL, m.depth) : m.depth, dr = row ? Math.min(m.eR - row[1], m.depth) : m.depth; let q = T(m.eL, y + m.step), z = T(m.eL + dl, y); ctx.fillRect(q[0], q[1], z[0] - q[0], z[1] - q[1]); q = T(m.eR - dr, y + m.step); z = T(m.eR, y); ctx.fillRect(q[0], q[1], z[0] - q[0], z[1] - q[1]); });
  // neue Abstände
  ctx.fillStyle = 'rgba(70,160,70,0.22)'; a = T(x0, m.zone[1]); b = T(m.eL, m.zone[0]); ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); a = T(m.eR, m.zone[1]); b = T(x1, m.zone[0]); ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  // Umriss
  ctx.beginPath(); for (const Q of f.flatPaths(name, app.master)) { const n = Q.pts.length; Q.pts.forEach((pt, i) => { const c = T(...pt.a); if (i === 0) ctx.moveTo(c[0], c[1]); const nx = Q.pts[(i + 1) % n]; if (i < n - 1 || Q.closed !== false) { const c1 = T(...pt.r), c2 = T(...nx.l), c3 = T(...nx.a); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], c3[0], c3[1]); } }); ctx.closePath(); }
  ctx.fillStyle = 'rgba(30,40,60,0.85)'; ctx.fill('evenodd');
  ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1; for (const x of [x0, x1]) { const q = T(x, yTop), z = T(x, yBot); ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(z[0], z[1]); ctx.stroke(); }
  ctx.fillStyle = '#2f6fdf'; ctx.font = '11px system-ui'; ctx.fillText((r ? 'LSB ' + r.lsb + (shownKey(f, name, app.master, 'lsb') ? ' (key)' : '') + '   RSB ' + r.rsb + (shownKey(f, name, app.master, 'rsb') ? ' (key)' : '') : '') + '   ' + (m.rule ? m.rule.label + ' ×' + m.rule.factor : ''), 8, H - 6);
}
async function openAutoSpace() {
  const font = curTab().type === 'font'; const names = font ? [...app.fontSel] : [activeGlyphName()].filter(Boolean);
  if (!names.length) { toast('Select one or more glyphs first.', 'info'); return; }
  const o = asOpts(); if (o.area == null) { const cg = ['n', 'H', names[0]].find((n) => app.font.glyph(n)); o.area = (cg && calibrate(cg, app.master, o)) ?? 400; }
  const num = (id, lbl, v, tip) => '<label class="dlgRow" title="' + esc(tip) + '"><span>' + lbl + '</span><input id="' + id + '" value="' + esc(v) + '" style="width:70px"></label>';
  const rows = o.rules.map((r) => '<tr><td>' + esc(r.label) + '</td><td><input data-rf="' + r.id + '" value="' + r.factor + '" style="width:50px"></td><td><input data-rr="' + r.id + '" value="' + esc(r.ref) + '" style="width:70px" placeholder="x-height"></td></tr>').join('');
  const body = '<p class="dlgHint">Sets the sidebearings of ' + (names.length === 1 ? '“' + esc(names[0]) + '”' : names.length + ' glyphs') + ' so that each side holds the same amount of white space. Metrics keys are kept.</p>' +
    '<div style="display:flex;gap:14px"><div>' + num('asArea', 'Area', o.area, 'White space per side (larger = looser). Calibrate takes it from a well-spaced glyph.') +
    '<button class="btn" id="asCal" type="button" style="margin:0 0 6px 0">Calibrate from</button> <input id="asCalG" value="' + (app.font.glyph('n') ? 'n' : app.font.glyph('H') ? 'H' : esc(names[0])) + '" style="width:60px">' +
    num('asDepth', 'Depth %', o.depth, 'How deep open counters count, in % of the x-height') + num('asOver', 'Overshoot %', o.over, 'Extends the measured zone above and below the reference glyph') +
    '<table class="asRules" style="font-size:12px;margin-top:6px"><tr><th>Rule</th><th>Factor</th><th>Reference</th></tr>' + rows + '</table>' +
    '<label class="chk"><input type="checkbox" id="asAll"' + (app.settings.autospace && app.settings.autospace.all ? ' checked' : '') + '> In all masters</label></div>' +
    '<div><canvas id="asCv" width="300" height="280" style="border:1px solid #d6e0f2;border-radius:4px"></canvas><div><select id="asPg">' + names.slice(0, 200).map((n) => '<option>' + esc(n) + '</option>').join('') + '</select></div></div></div>';
  const read = () => { const g = (id) => document.getElementById(id); const q = { area: parseFloat(g('asArea').value), depth: parseFloat(g('asDepth').value) || 0, over: parseFloat(g('asOver').value) || 0, rules: o.rules.map((r) => ({ ...r, factor: parseFloat(document.querySelector('[data-rf="' + r.id + '"]').value) || 1, ref: document.querySelector('[data-rr="' + r.id + '"]').value.trim() })) }; if (isNaN(q.area)) q.area = null; return q; };
  const redraw = () => { const cv = document.getElementById('asCv'); if (cv) drawPreview(cv, document.getElementById('asPg').value, read()); };
  const pr = dialog('Auto Spacing', body, [{ label: 'Cancel', value: null }, { label: 'Apply', primary: true, value: 'ok' }], { onInput: redraw });
  setTimeout(() => { redraw(); const c = document.getElementById('asCal'); if (c) c.onclick = () => { const q = read(); const v = calibrate(document.getElementById('asCalG').value.trim(), app.master, q); if (v == null) { toast('That glyph cannot be measured.', 'warn'); return; } document.getElementById('asArea').value = v; redraw(); }; }, 30);
  const r = await pr; if (r !== 'ok') return; const q = read(); if (q.area == null) { toast('Area must be a number.', 'warn'); return; }
  const all = document.getElementById('asAll').checked;
  app.settings.autospace = { area: q.area, depth: q.depth, over: q.over, all, rules: Object.fromEntries(q.rules.map((x) => [x.id, { factor: x.factor, ref: x.ref }])) }; saveSettings();
  const res = runAutoSpace(names, q, all); toast(res.length ? 'Spacing set for ' + new Set(res.map((x) => x.n)).size + ' glyph(s).' : 'Nothing could be measured.', res.length ? 'ok' : 'warn');
}
export function initAutoSpacer() {
  window.__ffAS = { measure, propose, calibrate, runAutoSpace, ruleOf, asOpts, openAutoSpace };
  cmd('autoSpacing', 'Glyph', 'Auto Spacing…', '', openAutoSpace, { enabled: () => !!app.font && (curTab().type === 'font' ? app.fontSel.size > 0 : !!activeGlyphName()), syn: 'letterspacer auto spacing sidebearings area depth automatic' });
}
