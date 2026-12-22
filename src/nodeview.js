// Ductus – node display like Glyphs: View › Show Nodes (In Foreground / In Background / Extra Nodes / Node Labels),
// open path ends as a crossbar, a light "ghost" of the old outline while dragging, the slanted metric frame for italics,
// LSB/RSB numbers and caret marks in the Text tool, and a context menu that only lists commands that fit.
import { app, cmd, changed, saveSettings, hooks, cmdById, activeLayer } from './app.js';
import { evHooks, evApi } from './editview.js';
import { segOf, segCount, tracePath } from './geom.js';

const UI = '10px system-ui, "Segoe UI", sans-serif';
const fmt = (v) => String(Math.round(v * 10) / 10);
const P = () => app.font.project;

// ---------- settings ----------
export const nodesFg = () => app.settings.showNodes !== false && app.tool !== 'text'; /* Handbuch: im Textmodus keine Punkte */
const nodesBg = () => !!app.settings.nodesBg;
const extraOn = () => !!app.settings.extraNodes;

// ---------- italic angle of the current master ----------
export function italicAngle() {
  const p = P(); if (!p) return 0; const m = (p.masters || []).find((x) => x.name === app.master) || {};
  const a = +(m.italicAngle ?? p.italicAngle ?? 0); return isFinite(a) ? a : 0;
}
function xHeightOf() { const p = P(); const m = (p.masters || []).find((x) => x.name === app.master) || {}; return +(m.xHeight ?? p.xHeight ?? 500) || 0; }
// x offset of a slanted vertical at height y (Glyphs measures italic sidebearings at half x-height)
export function slantDX(y) { const a = italicAngle(); if (!a) return 0; return (y - xHeightOf() / 2) * Math.tan(a * Math.PI / 180); }

// Slanted glyph frame (replaces the upright one when an italic angle is set)
export function drawItalicFrame(ctx, T, width, asc, desc, fill) {
  const q = (x, y) => T([x + slantDX(y), y]);
  const a = q(0, asc), b = q(width, asc), c = q(width, desc), d = q(0, desc);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = '#bbc1cc'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(d[0], d[1]); ctx.moveTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
}
// Placeholder letter of an empty glyph: slanted like the font (skew around the baseline point)
export function withSlant(ctx, x, y, f) {
  const a = italicAngle(); if (!a) { f(); return; }
  ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -Math.tan(a * Math.PI / 180), 1, 0, 0); ctx.translate(-x, -y); f(); ctx.restore();
}

// ---------- open path end: crossbar across the path direction ----------
export function openEndMark(ctx, Pp, i, T, col, r, lw = 1.6) {
  const n = Pp.pts.length; if (n < 2) return; const q = Pp.pts[i]; const nb = i === 0 ? Pp.pts[1] : Pp.pts[n - 2];
  const h = i === 0 ? q.r : q.l; const o = Math.hypot(h[0] - q.a[0], h[1] - q.a[1]) > 0.01 ? h : (i === 0 ? nb.l : nb.r);
  const to = Math.hypot(o[0] - q.a[0], o[1] - q.a[1]) > 0.01 ? o : nb.a;
  const A = T(q.a), B = T(to); let dx = B[0] - A[0], dy = B[1] - A[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  const L = r + 4; ctx.beginPath(); ctx.moveTo(A[0] - dy * L, A[1] + dx * L); ctx.lineTo(A[0] + dy * L, A[1] - dx * L); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
}

// ---------- Extra Nodes: where outlines cross (the nodes Remove Overlap would add) ----------
function flat(s, n = 24) { const o = []; for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; o.push([u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0], u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]]); } return o; }
function segX(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]]; const den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}
export function extraNodes(L) {
  const segs = []; L.paths.forEach((Pp, ci) => { for (let i = 0; i < segCount(Pp); i++) { const pl = flat(segOf(Pp, i)); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pl) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } segs.push({ ci, i, pl, bb: [x0, y0, x1, y1], n: segCount(Pp), closed: Pp.closed }); } });
  const out = []; const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5;
  for (let a = 0; a < segs.length; a++) for (let b = a + 1; b < segs.length; b++) {
    const A = segs[a], B = segs[b]; if (A.bb[2] < B.bb[0] - 0.01 || B.bb[2] < A.bb[0] - 0.01 || A.bb[3] < B.bb[1] - 0.01 || B.bb[3] < A.bb[1] - 0.01) continue;
    const adj = A.ci === B.ci && (Math.abs(A.i - B.i) === 1 || (A.closed && Math.abs(A.i - B.i) === A.n - 1));
    for (let k = 0; k < A.pl.length - 1; k++) for (let m = 0; m < B.pl.length - 1; m++) {
      const x = segX(A.pl[k], A.pl[k + 1], B.pl[m], B.pl[m + 1]); if (!x) continue;
      if (adj && (near(x, A.pl[0]) || near(x, A.pl[A.pl.length - 1]))) continue; // shared node of neighbouring segments
      if (!out.some((q) => near(q, x))) { x.at = [A.ci, (A.i + 1) % L.paths[A.ci].pts.length, B.ci, (B.i + 1) % L.paths[B.ci].pts.length]; out.push(x); } /* at: Endpunkte der beiden Segmente (für Ecken an Extra-Knoten) */
    }
  }
  return out;
}

// ---------- drawing hooks ----------
function hookUnder(ctx, it, T, L) {
  // ghost of the old outline while points are dragged (like Glyphs)
  const u = evApi.uiState(); const d = u && u.drag;
  if (d && d.orig && d.moved && /^(move|scale|rotate|pivot)$/.test(d.kind) && d.name === it.name && d.orig.paths) {
    ctx.save(); ctx.beginPath(); for (const Pp of d.orig.paths) tracePath(ctx, Pp, T); ctx.strokeStyle = 'rgba(47,111,223,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.stroke(); ctx.restore();
  }
}
function hookOver(ctx, it, T, L) {
  if (app.bgEdit) return;
  // nodes of the background (View › Show Nodes › In Background)
  const BG = L.background; if (nodesBg() && BG && BG.paths && BG.paths.length && app.settings.showBackground !== false) {
    ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(224,87,59,0.75)'; ctx.fillStyle = '#fff';
    for (const Pp of BG.paths) for (const q of Pp.pts) { const A = T(q.a); ctx.beginPath(); if (q.smooth) ctx.arc(A[0], A[1], 2.6, 0, Math.PI * 2); else ctx.rect(A[0] - 2.4, A[1] - 2.4, 4.8, 4.8); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  // Extra Nodes: crossings of overlapping outlines
  if (extraOn() && L.paths.length) { ctx.save(); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(47,111,223,0.85)';
    for (const x of extraNodes(L)) { const A = T(x); ctx.beginPath(); ctx.moveTo(A[0] - 3.5, A[1] - 3.5); ctx.lineTo(A[0] + 3.5, A[1] + 3.5); ctx.moveTo(A[0] + 3.5, A[1] - 3.5); ctx.lineTo(A[0] - 3.5, A[1] + 3.5); ctx.stroke(); }
    ctx.restore(); }
}
// Text tool: caret marks top/bottom and LSB/RSB under every glyph of the line (like Glyphs)
function hookTop(ctx, S) {
  if (app.tool !== 'text' || S.preview) return; const p = P(); const v = S.v; const t = S.t;
  if (app.settings.showMetrics !== false) { ctx.save(); ctx.font = UI; ctx.fillStyle = 'rgba(47,80,150,0.75)'; ctx.textBaseline = 'top';
    for (const it of S.items) { if (it.nl || it.missing) continue; const x0 = v.ox + it.x * v.s, x1 = v.ox + (it.x + it.w) * v.s; if (x1 < -40 || x0 > S.W + 40 || x1 - x0 < 28) continue;
      const b = app.font.bounds(it.name, app.master); if (!b) continue; const L = app.font.layer(it.name, app.master); const y = v.oy - (it.y + p.descender) * v.s + 4;
      ctx.textAlign = 'left'; ctx.fillText(fmt(b.xMin), x0 + 2, y); ctx.textAlign = 'right'; ctx.fillText(fmt(L.width - b.xMax), x1 - 2, y); if (x1 - x0 >= 70) { ctx.textAlign = 'center'; ctx.fillText(fmt(L.width), (x0 + x1) / 2, y); } /* Handbuch: Randabstände UND Breite aller Glyphen */ }
    ctx.restore(); }
  const u = evApi.uiState(); if (!u || !u.caretOn || S.items.vertical) return;
  const c = t.cursor ?? t.text.length; const it = S.items.find((x) => x.i === c); const pos = it ? (S.items.rtl ? { x: it.x + it.w + (it.kern || 0) / 2, y: it.y } : { x: it.x - (it.kern || 0) / 2, y: it.y }) : S.items.end; if (!pos) return;
  const x = v.ox + pos.x * v.s, yT = v.oy - (pos.y + p.ascender) * v.s, yB = v.oy - (pos.y + p.descender) * v.s; const k = 5;
  ctx.save(); ctx.fillStyle = '#2f6fdf'; ctx.beginPath(); ctx.moveTo(x - k, yT - k); ctx.lineTo(x + k, yT - k); ctx.lineTo(x, yT + 1); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - k, yB + k); ctx.lineTo(x + k, yB + k); ctx.lineTo(x, yB - 1); ctx.closePath(); ctx.fill(); ctx.restore();
}

// ---------- context menu: only commands that fit ----------
const NODE_ONLY = new Set(['toggleSmooth', 'setStart', 'connectNodes', 'reconnectNodes', 'openCorner', 'sharpenCorner']); /* compFromSel auch bei gewählter Komponente (E255; enabled prüft das) */ /* Hints: auch auf der leeren Fläche (Stamm an der Klickstelle, Handbuch) */
export function fitMenu(d, ids) {
  if (d.where !== 'edit') return ids; const L = activeLayer(); const nodes = [...app.sel].filter((k) => k[0] === 'n').length;
  const hasPaths = !!(L && L.paths.length);
  const fits = (id) => {
    if (typeof id !== 'string' || id === '-') return true; const c = cmdById.get(id); if (!c) return false;
    if (c.enabled) { try { if (!c.enabled()) return false; } catch (e) { return false; } }
    if (NODE_ONLY.has(id) && !nodes) return false;
    if (id === 'setStart' && nodes !== 1) return false;
    if (/^(reverse|correctDirection|removeOverlap|addExtremes)$/.test(id) && !hasPaths) return false;
    if (id === 'removeOverlap' && L && L.paths.filter((x) => x.closed).length < 2 && !(L.components || []).length) return false;
    return true;
  };
  const out = []; for (const id of ids.filter(fits)) { if (id === '-' && (!out.length || out[out.length - 1] === '-')) continue; out.push(id); }
  while (out[out.length - 1] === '-') out.pop(); return out.length ? out : ids;
}

export function registerNodeView() {
  const tog = (id, label, key, def, syn, keys) => cmd(id, 'View', label, keys || '', () => { app.settings[key] = !(def ? app.settings[key] !== false : !!app.settings[key]); saveSettings(); changed('view'); }, { checked: () => (def ? app.settings[key] !== false : !!app.settings[key]), syn });
  tog('nodesFg', 'In Foreground', 'showNodes', true, 'show nodes points foreground', 'Ctrl+Shift+N'); /* Handbuch: ⌘⇧N */
  tog('nodesBg', 'In Background', 'nodesBg', false, 'show nodes points background');
  tog('extraNodes', 'Extra Nodes', 'extraNodes', false, 'show nodes intersections overlap crossing');
  evHooks.activeUnder.push(hookUnder); evHooks.activeOver.push(hookOver); evHooks.top.push(hookTop);
  setTimeout(() => hooks.ctx.push(fitMenu), 0); // last, after the other context additions
}
