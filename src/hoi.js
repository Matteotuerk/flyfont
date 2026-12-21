// Ductus – Higher-Order Interpolation (HOI), Werkzeug „I“ wie in Glyphs 4: Jeder Punkt kann zwischen zwei Mastern
// entlang einer Achse statt auf einer Geraden auf einer Kurve wandern – über einen Zwischenpunkt, zwei Griffe oder als
// Drehung um einen Mittelpunkt. Gespeichert wie im Glyphs-Dateiformat (Knoten-Attribut „hoi“, Schlüssel = Achsen-Tag,
// am unteren Knoten der Spanne): {ip:[x,y]} | {rc:[x,y]|"auto", rd:"cw"|"ccw"} | {tl, tu, al, au}.
// Vorschau (Regler, Instanzen) rechnet genau; beim Export entstehen dafür zusätzliche Zwischen-Ebenen (Brace) je Spanne.
import { app, changed, onChange, curTab, activeGlyphName, toast, snapshotLayer, recordLayer, saveSettings } from './app.js';
import { EXTRA_TOOLS, toolHooks } from './tools.js';
import { hoiHook, masterLocs, interpolateGlyph } from './layers.js';
import { pathsBounds, compMatrix, transformPath, reversePath } from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const axesP = () => { const a = app.font.project.axes || []; return a.length ? a : [{ name: 'Weight', tag: 'wght' }]; };
const tagOf = (a) => String((axesP()[a] || {}).tag || 'wght').trim();
const mObj = (n) => app.font.project.masters.find((m) => m.name === n);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const rot = (v, w) => [v[0] * Math.cos(w) - v[1] * Math.sin(w), v[0] * Math.sin(w) + v[1] * Math.cos(w)];
export const specOf = (p, tag) => (p && p.nd && p.nd.hoi && p.nd.hoi[tag]) || null;
export const kindOf = (s) => (!s ? 'linear' : s.ip ? 'ip' : s.rc != null ? 'rot' : 'bez');

// ---- Mathematik ----
function pathCenter(L, ci) { const P = L.paths[ci]; const b = P && pathsBounds([P]); return b ? [(b.xMin + b.xMax) / 2, (b.yMin + b.yMax) / 2] : [0, 0]; }
function rotInfo(A, B, s, cA, cB) {
  const auto = s.rc === 'auto' || !Array.isArray(s.rc); const c0 = auto ? cA : s.rc, c1 = auto ? cB : s.rc;
  const vA = sub(A, c0), vB = sub(B, c1); const aA = Math.atan2(vA[1], vA[0]), aB = Math.atan2(vB[1], vB[0]);
  let d = aB - aA; while (d > Math.PI) d -= 2 * Math.PI; while (d <= -Math.PI) d += 2 * Math.PI;
  if (s.rd === 'cw' && d > 0) d -= 2 * Math.PI; if (s.rd === 'ccw' && d < 0) d += 2 * Math.PI;
  return { c0, c1, rA: Math.hypot(vA[0], vA[1]), rB: Math.hypot(vB[0], vB[1]), aA, d };
}
// Lage eines Punkts zur Zeit t (0 = unterer, 1 = oberer Master); cA/cB: Mitte der Form (für Drehung „auto“)
export function hoiPos(A, B, s, t, cA, cB) {
  const k = kindOf(s);
  if (k === 'ip') { const C = sub(mul(s.ip, 2), mul(add(A, B), 0.5)); const u = 1 - t; return [u * u * A[0] + 2 * u * t * C[0] + t * t * B[0], u * u * A[1] + 2 * u * t * C[1] + t * t * B[1]]; }
  if (k === 'bez') { const [h1, h2] = handlesOf(A, B, s); const u = 1 - t; const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [w[0] * A[0] + w[1] * h1[0] + w[2] * h2[0] + w[3] * B[0], w[0] * A[1] + w[1] * h1[1] + w[2] * h2[1] + w[3] * B[1]]; }
  if (k === 'rot') { const R = rotInfo(A, B, s, cA || A, cB || B); const c = lerp(R.c0, R.c1, t); const r = R.rA + (R.rB - R.rA) * t; const a = R.aA + R.d * t; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; }
  return lerp(A, B, t);
}
export function handlesOf(A, B, s) {
  const d = sub(B, A), n = [-d[1], d[0]]; const tl = s.tl ?? 1 / 3, tu = s.tu ?? 1 / 3, al = +s.al || 0, au = +s.au || 0;
  return [add(add(A, mul(d, tl)), mul(n, al)), add(sub(B, mul(d, tu)), mul(n, au))];
}
function handlesToSpec(A, B, h1, h2) {
  const d = sub(B, A), n = [-d[1], d[0]], l2 = dot(d, d) || 1;
  return { tl: dot(sub(h1, A), d) / l2, al: dot(sub(h1, A), n) / l2, tu: -dot(sub(h2, B), d) / l2, au: dot(sub(h2, B), n) / l2 };
}
// Punkt mit Griffen: Lage über HOI, Griffe gleiten mit (bei Drehung mitgedreht)
function hoiNode(pA, pB, s, t, cA, cB) {
  const a = hoiPos(pA.a, pB.a, s, t, cA, cB);
  let w = 0; if (kindOf(s) === 'rot') w = rotInfo(pA.a, pB.a, s, cA || pA.a, cB || pB.a).d;
  const off = (k) => lerp(rot(sub(pA[k], pA.a), w * t), rot(sub(pB[k], pB.a), -w * (1 - t)), t);
  return { a, l: add(a, off('l')), r: add(a, off('r')) };
}

// ---- Spannen entlang einer Achse ----
// Master, die sich nur in Achse ax unterscheiden (gleiche übrige Koordinaten wie locs), sortiert
function lineMasters(g, ax, locs) {
  const ms = app.font.project.masters.filter((m) => g.layers[m.name]).map((m) => ({ name: m.name, l: masterLocs(m) }));
  return ms.filter((m) => m.l.every((v, i) => i === ax || Math.abs(v - locs[i]) < 1e-9)).sort((a, b) => a.l[ax] - b.l[ax]);
}
export function spanAt(g, ax, locs) {
  const ms = lineMasters(g, ax, locs); for (let i = 0; i + 1 < ms.length; i++) { const lo = ms[i], hi = ms[i + 1]; const v = locs[ax];
    if (v >= lo.l[ax] - 1e-9 && v <= hi.l[ax] + 1e-9 && hi.l[ax] > lo.l[ax]) return { lo: lo.name, hi: hi.name, t: (v - lo.l[ax]) / (hi.l[ax] - lo.l[ax]) }; }
  return null;
}
export function glyphHasHOI(g) { for (const m of app.font.masters) { const L = g.layers[m]; if (L) for (const P of L.paths) for (const q of P.pts) if (q.nd && q.nd.hoi && Object.keys(q.nd.hoi).length) return true; } return false; }
const sameStruct = (A, B) => A && B && A.paths.length === B.paths.length && A.paths.every((P, i) => P.pts.length === B.paths[i].pts.length);
// Interpolierte Ebene nachträglich auf die HOI-Bahnen setzen (Abweichung von der Geraden je Punkt dazu)
function applyHOI(name, locs, layer) {
  const g = app.font.glyph(name); if (!g || !glyphHasHOI(g)) return layer;
  axesP().forEach((_, ax) => {
    const tag = tagOf(ax); const sp = spanAt(g, ax, locs); if (!sp || sp.t <= 0 || sp.t >= 1) return;
    const A = g.layers[sp.lo], B = g.layers[sp.hi]; if (!sameStruct(A, B) || !sameStruct(A, layer)) return;
    A.paths.forEach((P, ci) => { let cA = null, cB = null; P.pts.forEach((pA, i) => {
      const s = specOf(pA, tag); if (!s) return; const pB = B.paths[ci].pts[i]; if (kindOf(s) === 'rot' && !cA) { cA = pathCenter(A, ci); cB = pathCenter(B, ci); }
      const h = hoiNode(pA, pB, s, sp.t, cA, cB); const q = layer.paths[ci].pts[i]; const lin = lerp(pA.a, pB.a, sp.t);
      const da = sub(h.a, lin); const dl = sub(h.l, lerp(pA.l, pB.l, sp.t)), dr = sub(h.r, lerp(pA.r, pB.r, sp.t));
      q.a = add(q.a, da); q.l = add(q.l, dl); q.r = add(q.r, dr); }); });
  });
  return layer;
}

// ---- Export: zusätzliche Zwischen-Ebenen (Brace) je HOI-Spanne, damit Variable Font und Instanzen der Kurve folgen ----
// Glyphe an einer Achsenstelle mit aufgelösten Komponenten (Bestandteile ebenfalls mit HOI)
function flatAt(name, locs, mk, depth = 0) {
  const ip = interpolateGlyph(name, locs, { parts: true }); if (!ip) return []; const L = ip.layer; const out = L.paths.slice();
  if (depth < 6) for (const c of L.components || []) { const sp = c.piece && Object.keys(c.piece).length ? app.font.smartPaths(c, mk) : null; const sub = sp || flatAt(c.ref, locs, mk, depth + 1); const t = compMatrix(c); const at = c.attr || {}; for (const P of sub) out.push(transformPath(+at.reverse ? reversePath(P) : P, t)); }
  return out;
}
export function addHOIBraces(project, raws, steps = 8) {
  let n = 0; const byName = new Map(raws.map((r) => [r.name, r])); const S = project.glyphSettings || {};
  for (const g of app.font.glyphs) {
    if (!glyphHasHOI(g)) continue; const raw = byName.get(g.name); if (!raw) continue;
    const seen = new Set();
    axesP().forEach((_, ax) => {
      const tag = tagOf(ax); for (const m of app.font.project.masters) {
        const L = g.layers[m.name]; if (!L || !L.paths.some((P) => P.pts.some((q) => specOf(q, tag)))) continue;
        const l0 = masterLocs(m); const ms = lineMasters(g, ax, l0); const i = ms.findIndex((x) => x.name === m.name); if (i < 0 || i + 1 >= ms.length) continue;
        const hi = ms[i + 1].l;
        for (let k = 1; k < steps; k++) { const locs = l0.map((v, a) => (a === ax ? v + (hi[ax] - v) * k / steps : v)); const key = m.name + ' {' + locs.map((v) => +v.toFixed(3)).join(', ') + '}'; if (seen.has(key)) continue; seen.add(key);
          const ip = interpolateGlyph(g.name, locs, { parts: true }); if (!ip || ip.incompatible) continue; const IL = ip.layer;
          const flat = IL.components && IL.components.length ? flatAt(g.name, locs, m.name) : IL.paths; /* Pfade + Komponenten werden aufgelöst exportiert (model.toEngine): Zwischen-Ebene ebenso */
          raw.layers[key] = { contours: flat.map((P) => ({ pts: P.pts.map((p) => ({ a: p.a.slice(), l: p.l.slice(), r: p.r.slice() })), ...(P.closed ? {} : { open: true }) })), anchors: (IL.anchors || []).map((a) => ({ ...a })) };
          const st = S[g.name]; if (st) { st.masterMetrics = st.masterMetrics || {}; const b = pathsBounds(flat); st.masterMetrics[key] = b ? { lsb: String(b.xMin), rsb: String(IL.width - b.xMax), lsbNum: b.xMin, rsbNum: IL.width - b.xMax } : { width: String(IL.width) }; }
          n++; }
      }
    });
  }
  return n;
}

// ---- Werkzeug ----
let H = null; // { sel: {ci, i, span:'down'|'up'}, drag: {...} }
const curAx = () => { const n = axesP().length; const a = +app.settings.hoiAxis || 0; return a < n ? a : 0; };
function ctx() {
  const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g) return null; const m = app.master; const L = g.layers[m]; if (!L) return null;
  const ax = curAx(); const ms = lineMasters(g, ax, masterLocs(mObj(m))); const i = ms.findIndex((x) => x.name === m);
  const down = i > 0 ? ms[i - 1].name : null, up = i >= 0 && i + 1 < ms.length ? ms[i + 1].name : null;
  return { name, g, L, ax, tag: tagOf(ax), D: down && sameStruct(g.layers[down], L) ? g.layers[down] : null, U: up && sameStruct(g.layers[up], L) ? g.layers[up] : null, down, up };
}
// Spanne eines Knotens: untere/obere Ebene + Schlüssel des unteren Masters
function spanOf(c, ci, i, span) {
  if (span === 'down') { if (!c.D) return null; return { lo: c.D, hi: c.L, loKey: c.down, pA: c.D.paths[ci].pts[i], pB: c.L.paths[ci].pts[i], cA: pathCenter(c.D, ci), cB: pathCenter(c.L, ci) }; }
  if (!c.U) return null; return { lo: c.L, hi: c.U, loKey: app.master, pA: c.L.paths[ci].pts[i], pB: c.U.paths[ci].pts[i], cA: pathCenter(c.L, ci), cB: pathCenter(c.U, ci) };
}
function knobsOf(c, ci, i, span) {
  const S = spanOf(c, ci, i, span); if (!S) return []; const s = specOf(S.pA, c.tag); const k = kindOf(s); const out = [];
  if (k === 'bez') { const [h1, h2] = handlesOf(S.pA.a, S.pB.a, s); out.push({ t: 'h1', p: h1 }, { t: 'h2', p: h2 }); }
  else out.push({ t: 'mid', p: hoiPos(S.pA.a, S.pB.a, s, 0.5, S.cA, S.cB) });
  if (k === 'rot' && Array.isArray(s.rc)) out.push({ t: 'rc', p: s.rc });
  return out.map((o) => ({ ...o, ci, i, span }));
}
function allKnobs(c) { const out = []; c.L.paths.forEach((P, ci) => P.pts.forEach((_, i) => { for (const sp of ['down', 'up']) out.push(...knobsOf(c, ci, i, sp)); })); return out; }
function setSpec(c, sel, fn, label) {
  const S = spanOf(c, sel.ci, sel.i, sel.span); if (!S) return; const before = snapshotLayer(c.name, S.loKey);
  const p = S.pA; const old = specOf(p, c.tag); const nw = fn(old ? JSON.parse(JSON.stringify(old)) : null, S);
  p.nd = p.nd || {}; p.nd.hoi = p.nd.hoi || {}; if (nw) p.nd.hoi[c.tag] = nw; else { delete p.nd.hoi[c.tag]; if (!Object.keys(p.nd.hoi).length) delete p.nd.hoi; if (!Object.keys(p.nd).length) delete p.nd; }
  if (label) recordLayer(label, c.name, S.loKey, before); else changed('layer');
}
export function setKind(kind) {
  const c = ctx(); if (!c || !H || !H.sel) return toast('Select an interpolation knob first (HOI tool).', 'info', 2000);
  setSpec(c, H.sel, (old, S) => {
    const k = kindOf(old); if (kind === 'linear') return null;
    if (kind === 'ip') return { ip: k === 'linear' || !old ? lerp(S.pA.a, S.pB.a, 0.5).map(r2) : hoiPos(S.pA.a, S.pB.a, old, 0.5, S.cA, S.cB).map(r2) };
    if (kind === 'bez') { if (k === 'ip') { const C = sub(mul(old.ip, 2), mul(add(S.pA.a, S.pB.a), 0.5)); return handlesToSpec(S.pA.a, S.pB.a, lerp(S.pA.a, C, 2 / 3), lerp(S.pB.a, C, 2 / 3)); } return k === 'bez' ? old : { tl: 1 / 3, tu: 1 / 3, al: 0, au: 0 }; }
    if (kind === 'rot') return k === 'rot' ? old : { rc: 'auto' };
    return old;
  }, 'HOI: ' + ({ linear: 'Linear', ip: 'Intermediate Point', bez: 'Handles', rot: 'Rotation' }[kind]));
  renderBox();
}
const r2 = (v) => Math.round(v * 100) / 100;
function down(e, p, s) {
  const c = ctx(); if (!c) return true; const tol = 7 / s;
  if (e.button === 2) return false;
  const hit = allKnobs(c).filter((k) => Math.hypot(k.p[0] - p[0], k.p[1] - p[1]) <= tol).sort((a, b) => (a.t === 'rc') - (b.t === 'rc'))[0];
  if (!hit) { H = { sel: null }; renderBox(); changed('view'); return true; }
  const S = spanOf(c, hit.ci, hit.i, hit.span); H = { sel: { ci: hit.ci, i: hit.i, span: hit.span }, drag: { t: hit.t, start: p.slice(), before: snapshotLayer(c.name, S.loKey), key: S.loKey, moved: false } };
  renderBox(); changed('view'); return true;
}
function move(e, p) {
  if (!H || !H.drag) return false; const c = ctx(); if (!c) return false; const D = H.drag; const S = spanOf(c, H.sel.ci, H.sel.i, H.sel.span); if (!S) return false;
  if (!D.moved && Math.hypot(p[0] - D.start[0], p[1] - D.start[1]) < 1) return true; D.moved = true; const q = [r2(p[0]), r2(p[1])];
  const pp = S.pA; pp.nd = pp.nd || {}; pp.nd.hoi = pp.nd.hoi || {}; const s = specOf(pp, c.tag);
  if (D.t === 'mid') { if (kindOf(s) === 'rot') return true; pp.nd.hoi[c.tag] = { ip: q }; }
  else if (D.t === 'h1' || D.t === 'h2') { const [h1, h2] = handlesOf(S.pA.a, S.pB.a, s); pp.nd.hoi[c.tag] = handlesToSpec(S.pA.a, S.pB.a, D.t === 'h1' ? q : h1, D.t === 'h2' ? q : h2); }
  else if (D.t === 'rc') pp.nd.hoi[c.tag] = { ...s, rc: q };
  app.font.touch && app.font.touch(); changed('layer'); renderBox(); return true;
}
function up() { if (!H || !H.drag) return false; const D = H.drag; H.drag = null; const c = ctx(); if (c && D.moved) recordLayer('HOI: Edit Curve', c.name, D.key, D.before); return true; }
function draw(cx, T, s) {
  const c = ctx(); if (!c) return; cx.save();
  const dia = (q, col) => { const a = T(q); cx.beginPath(); cx.moveTo(a[0], a[1] - 4.5); cx.lineTo(a[0] + 4.5, a[1]); cx.lineTo(a[0], a[1] + 4.5); cx.lineTo(a[0] - 4.5, a[1]); cx.closePath(); cx.fillStyle = col; cx.fill(); };
  c.L.paths.forEach((P, ci) => P.pts.forEach((pt, i) => {
    for (const sp of ['down', 'up']) { const S = spanOf(c, ci, i, sp); if (!S) continue; const sx = specOf(S.pA, c.tag); const on = H && H.sel && H.sel.ci === ci && H.sel.i === i && H.sel.span === sp;
      cx.strokeStyle = sx ? (on ? '#2f6fdf' : 'rgba(47,111,223,0.7)') : 'rgba(120,130,150,0.7)'; cx.lineWidth = on ? 1.4 : 1; cx.setLineDash(sx ? [] : [2, 3]); cx.beginPath();
      for (let k = 0; k <= 24; k++) { const a = T(hoiPos(S.pA.a, S.pB.a, sx, k / 24, S.cA, S.cB)); if (k) cx.lineTo(a[0], a[1]); else cx.moveTo(a[0], a[1]); } cx.stroke(); cx.setLineDash([]);
      for (const kb of knobsOf(c, ci, i, sp)) { const a = T(kb.p);
        if (kb.t === 'h1' || kb.t === 'h2') { const base = T(kb.t === 'h1' ? S.pA.a : S.pB.a); cx.strokeStyle = 'rgba(47,111,223,0.55)'; cx.beginPath(); cx.moveTo(base[0], base[1]); cx.lineTo(a[0], a[1]); cx.stroke(); }
        if (kb.t === 'rc') { cx.strokeStyle = '#2f6fdf'; cx.beginPath(); cx.moveTo(a[0] - 6, a[1]); cx.lineTo(a[0] + 6, a[1]); cx.moveTo(a[0], a[1] - 6); cx.lineTo(a[0], a[1] + 6); cx.stroke(); continue; }
        cx.beginPath(); cx.arc(a[0], a[1], on ? 4.5 : 3.5, 0, Math.PI * 2); cx.fillStyle = sx ? (on ? '#2f6fdf' : '#fff') : '#b8c0cc'; cx.fill(); cx.strokeStyle = sx ? '#2f6fdf' : '#8f98a8'; cx.lineWidth = 1; cx.stroke(); } }
    if (c.D) dia(c.D.paths[ci].pts[i].a, '#f2d98a'); if (c.U) dia(c.U.paths[ci].pts[i].a, '#6b3fa0'); dia(pt.a, '#2f6fdf');
  }));
  if (!c.D && !c.U) { cx.fillStyle = '#5a6b86'; cx.font = '12px system-ui, sans-serif'; const a = T([0, -60]); cx.fillText('No compatible neighbour master along ' + (axesP()[c.ax].name || c.tag) + '.', a[0], a[1]); }
  cx.restore();
}

// ---- Info-Feld unten rechts: Achse, Art, Drehung, Zeitverlauf ----
let box = null, raf = 0;
function renderBox() {
  const show = app.tool === 'hoi' && curTab() && curTab().type === 'edit';
  if (!box) { box = document.createElement('div'); box.id = 'hoiBox'; box.className = 'hoiBox'; document.body.appendChild(box); wireBox(); }
  box.hidden = !show; if (!show) { cancelAnimationFrame(raf); raf = 0; return; }
  const c = ctx(); const ax = curAx(); const S = c && H && H.sel ? spanOf(c, H.sel.ci, H.sel.i, H.sel.span) : null; const s = S ? specOf(S.pA, c.tag) : null; const k = kindOf(s);
  const opt = (v, l, cur) => '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + l + '</option>';
  let h = '<div class="hoiRow"><span>Axis</span><select id="hoiAx">' + axesP().map((a, i) => opt(String(i), esc(a.name || a.tag), String(ax))).join('') + '</select></div>';
  if (!S) h += '<div class="hoiHint">Drag the grey knob between two master positions of a node to bend its interpolation path.</div>';
  else {
    h += '<div class="hoiRow"><span>Interpolation</span><select id="hoiKind">' + opt('linear', 'Linear', k) + opt('ip', 'Intermediate Point', k) + opt('bez', 'Handles', k) + opt('rot', 'Rotation', k) + '</select></div>';
    if (k === 'ip') h += '<div class="hoiRow"><span>Point</span><input id="hoiX" value="' + r2(s.ip[0]) + '"><input id="hoiY" value="' + r2(s.ip[1]) + '"></div>';
    if (k === 'rot') { const auto = !Array.isArray(s.rc); h += '<div class="hoiRow"><span>Center</span>' + (auto ? '<i class="muted">auto</i>' : '<input id="hoiX" value="' + r2(s.rc[0]) + '"><input id="hoiY" value="' + r2(s.rc[1]) + '">') + '<button class="pbtn" id="hoiCB" title="Center bounds: put the center into the middle of the path">center bounds</button>' + (auto ? '' : '<button class="pbtn" id="hoiAuto" title="Center follows the shape">auto</button>') + '</div>';
      h += '<div class="hoiRow"><span>Direction</span><select id="hoiDir">' + opt('', 'Automatic', s.rd || '') + opt('cw', 'Clockwise', s.rd || '') + opt('ccw', 'Counterclockwise', s.rd || '') + '</select></div>'; }
    h += '<canvas id="hoiGraph" width="180" height="96" title="Timing: white = linear time, green = along the curve"></canvas>';
  }
  box.innerHTML = h; if (S) startGraph(S, s);
}
function startGraph(S, s) {
  cancelAnimationFrame(raf); const cv = box.querySelector('#hoiGraph'); if (!cv) return; const g = cv.getContext('2d');
  const N = 60; const pts = []; for (let k = 0; k <= N; k++) pts.push(hoiPos(S.pA.a, S.pB.a, s, k / N, S.cA, S.cB));
  const acc = [0]; for (let k = 1; k <= N; k++) acc.push(acc[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); const tot = acc[N] || 1;
  const W = 90, Hh = 90, ox = 3, oy = 3; const t0 = performance.now();
  const frame = () => {
    if (!cv.isConnected) return; g.clearRect(0, 0, cv.width, cv.height);
    g.strokeStyle = '#cfdcf3'; g.strokeRect(ox, oy, W, Hh); g.beginPath(); g.moveTo(ox, oy + Hh); g.lineTo(ox + W, oy); g.stroke();
    g.strokeStyle = '#2f6fdf'; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k <= N; k++) { const x = ox + W * k / N, y = oy + Hh - Hh * acc[k] / tot; if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); g.lineWidth = 1;
    const ph = ((performance.now() - t0) / 2000) % 2; const t = ph < 1 ? ph : 2 - ph; const kk = Math.round(t * N);
    const bx = ox + W + 14; g.strokeStyle = '#cfdcf3'; g.beginPath(); g.moveTo(bx, oy); g.lineTo(bx, oy + Hh); g.moveTo(bx + 16, oy); g.lineTo(bx + 16, oy + Hh); g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = '#8f98a8'; g.beginPath(); g.arc(bx, oy + Hh - Hh * t, 5, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#3fae5a'; g.beginPath(); g.arc(bx + 16, oy + Hh - Hh * acc[kk] / tot, 5, 0, 7); g.fill();
    raf = requestAnimationFrame(frame); };
  raf = requestAnimationFrame(frame);
}
function wireBox() {
  box.addEventListener('change', (e) => { const t = e.target; const c = ctx();
    if (t.id === 'hoiAx') { app.settings.hoiAxis = +t.value; saveSettings(); H = null; renderBox(); changed('view'); return; }
    if (!c || !H || !H.sel) return;
    if (t.id === 'hoiKind') return setKind(t.value);
    if (t.id === 'hoiDir') return setSpec(c, H.sel, (o) => { if (t.value) o.rd = t.value; else delete o.rd; return o; }, 'HOI: Direction');
    if (t.id === 'hoiX' || t.id === 'hoiY') { const x = +box.querySelector('#hoiX').value, y = +box.querySelector('#hoiY').value; if (isNaN(x) || isNaN(y)) return; setSpec(c, H.sel, (o) => (o.ip ? { ip: [x, y] } : { ...o, rc: [x, y] }), 'HOI: Edit Point'); renderBox(); }
  });
  box.addEventListener('click', (e) => { const c = ctx(); if (!c || !H || !H.sel) return;
    if (e.target.id === 'hoiCB') { setSpec(c, H.sel, (o, S) => ({ ...o, rc: S.cA.map(r2) }), 'HOI: Center Bounds'); renderBox(); }
    if (e.target.id === 'hoiAuto') { setSpec(c, H.sel, (o) => ({ ...o, rc: 'auto' }), 'HOI: Automatic Center'); renderBox(); } });
}
export function initHOI() {
  EXTRA_TOOLS.add('hoi'); toolHooks.hoi = { down, move, up, draw };
  hoiHook.fn = applyHOI;
  onChange(() => { if (app.tool !== 'hoi' && (!box || box.hidden)) return; if (!(H && H.drag)) renderBox(); });
  document.addEventListener('keydown', (e) => {
    if (app.tool !== 'hoi' || !H || !H.sel || /INPUT|SELECT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); setKind('linear'); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const c = ctx(); const S = c && spanOf(c, H.sel.ci, H.sel.i, H.sel.span); if (S && kindOf(specOf(S.pA, c.tag)) === 'ip') setKind('bez'); }
  }, true);
  document.addEventListener('contextmenu', (e) => {
    if (app.tool !== 'hoi' || !e.target.closest || !e.target.closest('#editCanvas') || !H || !H.sel) return; e.preventDefault(); e.stopPropagation();
    const c = ctx(); const S = c && spanOf(c, H.sel.ci, H.sel.i, H.sel.span); const k = S ? kindOf(specOf(S.pA, c.tag)) : 'linear';
    const items = [{ label: 'Interpolation', disabled: true }, ...[['linear', 'Linear'], ['ip', 'Intermediate Point'], ['bez', 'Handles'], ['rot', 'Rotation']].map(([v, l]) => ({ label: l, checked: k === v, run: () => setKind(v) }))];
    window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'hoi', items, x: e.clientX, y: e.clientY } }));
  }, true);
  window.__ffHOI = { hoiPos, handlesOf, spanAt, setKind, addHOIBraces, interp: interpolateGlyph, state: () => H };
}
export const HOI_TOOL = { id: 'hoi', label: 'Higher-Order Interpolation (drag the knob between master positions to bend a node’s path · Return: handles · Delete: linear)', key: 'I' };
export const HOI_ICON = '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M4 15 C5 6, 13 4, 16 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.2 2"/><path d="M4 15 L16 5" stroke="currentColor" stroke-width="0.8" opacity="0.5"/><path d="M4 12.5 L6.5 15 L4 17.5 L1.5 15Z M16 2.5 L18.5 5 L16 7.5 L13.5 5Z" fill="currentColor"/></svg>';
