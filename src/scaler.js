// Ductus – Skalieren mit Stammausgleich (Filter › Scale with Stem Compensation…), Arbeitsweise wie die bekannten Scaler-Plug-ins:
// Breite und Höhe getrennt skalieren, die Stammdicken bleiben trotzdem gleich (oder werden auf einen Wunschwert gebracht).
// Dazu wird zwischen dem aktiven Master und einem zweiten Master inter- bzw. extrapoliert – waagrecht mit einem anderen Faktor
// als senkrecht – und danach skaliert. Nützlich für Kapitälchen, hoch-/tiefgestellte Ziffern und um nur das Gewicht zu ändern.
import { app, cmd, editFont, toast, changed, curTab, activeGlyphName, saveSettings } from './app.js';
import { dialog } from './main.js';
import { measureDimensions } from '../engine/stems.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => app.font.project;
const masterObj = (name) => P().masters.find((m) => m.name === name);
// Stammdicken eines Masters: Dimensions-Palette, sonst Font Info › Stems, sonst gemessen an H/n/o/t
export function stemsOf(name, upper) {
  const m = masterObj(name) || {}; const d = m.dims || {};
  let v = upper ? d.HV ?? d.nV : d.nV ?? d.HV; let h = upper ? d.HH ?? d.oH ?? d.tH : d.oH ?? d.tH ?? d.HH;
  if (v == null) v = m.stemV; if (h == null) h = m.stemH;
  if (v == null || h == null) { const r = measureDimensions((n) => (app.font.glyph(n) ? app.font.flatPaths(n, name).filter((Q) => Q.closed !== false) : null), Object.assign({}, P(), m));
    if (v == null) v = upper ? r.HV ?? r.nV : r.nV ?? r.HV; if (h == null) h = upper ? r.HH ?? r.oH ?? r.tH : r.oH ?? r.tH ?? r.HH; }
  return { v: v != null ? +v : null, h: h != null ? +h : null };
}
const lerp = (a, b, t) => a + (b - a) * t;
const sameShape = (A, B) => A.paths.length === B.paths.length && A.paths.every((Q, i) => Q.pts.length === B.paths[i].pts.length);
// Neue Ebene aus A (aktiver Master) und B (Partner): x mit tx, y mit ty interpolieren, dann skalieren und verschieben
export function scaleLayer(A, B, tx, ty, sx, sy, dy) {
  const X = (a, b) => lerp(a, b, tx) * sx, Y = (a, b) => lerp(a, b, ty) * sy + dy;
  const pt = (p, q) => [X(p[0], q[0]), Y(p[1], q[1])].map((v) => Math.round(v));
  const out = JSON.parse(JSON.stringify(A));
  out.paths = A.paths.map((Q, i) => ({ ...JSON.parse(JSON.stringify(Q)), pts: Q.pts.map((p, j) => { const q = B.paths[i].pts[j]; return { ...p, a: pt(p.a, q.a), l: pt(p.l, q.l), r: pt(p.r, q.r) }; }) }));
  out.anchors = A.anchors.map((a) => { const b = B.anchors.find((x) => x.name === a.name) || a; const r = pt([a.x, a.y], [b.x, b.y]); return { ...a, x: r[0], y: r[1] }; });
  out.components = A.components.map((c) => ({ ...c, x: Math.round((+c.x || 0) * sx), y: Math.round((+c.y || 0) * sy + dy), sx: (c.sx ?? 1) * sx, sy: (c.sy ?? 1) * sy }));
  out.width = Math.round(lerp(A.width, B.width, tx) * sx);
  delete out.keys; return out;
}
// Faktoren: Stamm nach dem Skalieren = Wunsch → (sA + t·(sB − sA))·s = Ziel
export function factors(sA, sB, s, target) { if (sA == null || sB == null || Math.abs(sB - sA) < 0.5) return null; return (target / s - sA) / (sB - sA); }

async function openScaler() {
  const ms = app.font.masters; if (ms.length < 2) { toast('Scaling with stem compensation needs two compatible masters (for example Light and Bold): the stems are kept by interpolating between them.', 'warn', 6000); return; }
  const font = curTab().type === 'font'; const names = font ? [...app.fontSel] : [activeGlyphName()].filter(Boolean);
  if (!names.length) { toast('Select one or more glyphs first.', 'info'); return; }
  const cur = app.master; const others = ms.filter((m) => m !== cur);
  const sA = stemsOf(cur, true); const best = others.slice().sort((a, b) => Math.abs((stemsOf(b, true).v ?? 0) - (sA.v ?? 0)) - Math.abs((stemsOf(a, true).v ?? 0) - (sA.v ?? 0)))[0];
  const st = app.settings.scaler || {}; const num = (id, lbl, v, tip) => '<label class="dlgRow" title="' + esc(tip) + '"><span>' + lbl + '</span><input id="' + id + '" value="' + esc(v) + '" style="width:80px"></label>';
  const body = '<p class="dlgHint">Scales ' + (names.length === 1 ? '“' + esc(names[0]) + '”' : names.length + ' glyphs') + ' and keeps the stem weights by interpolating between “' + esc(cur) + '” and a second master. Typical: small caps 80 % / 80 %, superiors 60 % / 60 % raised.</p>' +
    num('scW', 'Width %', st.w ?? 100, 'Horizontal scale') + num('scH', 'Height %', st.h ?? 100, 'Vertical scale') +
    num('scV', 'Vertical stems', st.keep === false && st.v != null ? st.v : sA.v ?? '', 'Wanted thickness of vertical stems after scaling (default: as now)') +
    num('scHs', 'Horizontal stems', st.keep === false && st.hs != null ? st.hs : sA.h ?? '', 'Wanted thickness of horizontal stems after scaling (default: as now)') +
    num('scY', 'Shift up', st.y ?? 0, 'Move the result up (units), for superiors') +
    '<label class="dlgRow"><span>Interpolate with</span><select id="scB">' + others.map((m) => '<option value="' + esc(m) + '"' + (m === best ? ' selected' : '') + '>' + esc(app.font.masterLabel(m)) + '</option>').join('') + '</select></label>' +
    '<label class="dlgRow"><span>New glyph suffix</span><input id="scSuf" value="' + esc(st.suf ?? '') + '" placeholder="empty = change the glyph, e.g. .sc" style="width:140px"></label>' +
    '<label class="chk"><input type="checkbox" id="scAll"' + (st.all ? ' checked' : '') + '> In all masters (each keeps its own stems)</label>';
  const r = await dialog('Scale with Stem Compensation', body, [{ label: 'Cancel', value: null }, { label: 'Scale', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const g = (id) => document.getElementById(id); const sx = parseFloat(g('scW').value) / 100, sy = parseFloat(g('scH').value) / 100, dy = parseFloat(g('scY').value) || 0;
  const tv = parseFloat(g('scV').value), th = parseFloat(g('scHs').value), Bm = g('scB').value, suf = g('scSuf').value.trim(), all = g('scAll').checked;
  if (!(sx > 0) || !(sy > 0)) { toast('Width and height must be more than 0 %.', 'warn'); return; }
  app.settings.scaler = { w: sx * 100, h: sy * 100, y: dy, suf, all, keep: tv === sA.v && th === sA.h, v: tv, hs: th }; saveSettings();
  const res = runScale(names, { sx, sy, dy, tv, th, partner: Bm, suffix: suf, all });
  toast(res.done + ' glyph(s) scaled' + (res.skipped.length ? '; skipped (masters not compatible or stems unknown): ' + res.skipped.slice(0, 8).join(' ') : '') + '.', res.done ? 'ok' : 'warn', 4500);
}
// opts: sx, sy, dy, tv/th (Zielstämme für den aktiven Master), partner, suffix, all
export function runScale(names, o) {
  const cur = app.master; const skipped = []; let done = 0;
  editFont('Scale with Stem Compensation', (f) => {
    for (const n of names) {
      const g0 = f.glyph(n); if (!g0) continue; const upper = /^[A-Z]/.test(n);
      const targetName = o.suffix ? n + (o.suffix.startsWith('.') ? o.suffix : '.' + o.suffix) : n;
      const ms = o.all ? f.masters : [cur]; const made = {};
      for (const M of ms) {
        const LA = g0.layers[M]; const a = stemsOf(M, upper);
        const wantV = M === cur && !isNaN(o.tv) ? o.tv : a.v, wantH = M === cur && !isNaN(o.th) ? o.th : a.h;
        // Partner: der gewählte Master, sonst (z. B. gleiche Stämme) der nächste passende
        const cands = [M === o.partner ? cur : o.partner, ...f.masters.filter((x) => x !== M && x !== o.partner && x !== cur), cur].filter((x, i, A) => x !== M && A.indexOf(x) === i);
        let res = null;
        for (const B of cands) {
          const LB = g0.layers[B]; if (!LA || !LB || !sameShape(LA, LB)) continue; const b = stemsOf(B, upper);
          const tx = o.sx === 1 && wantV === a.v ? 0 : factors(a.v, b.v, o.sx, wantV), ty = o.sy === 1 && wantH === a.h ? 0 : factors(a.h, b.h, o.sy, wantH);
          if (tx == null || ty == null) continue; res = scaleLayer(LA, LB, tx, ty, o.sx, o.sy, o.dy); break;
        }
        if (!res) { skipped.push(n); break; }
        made[M] = res;
      }
      if (Object.keys(made).length !== ms.length) continue;
      let tg = f.glyph(targetName); if (!tg) { tg = f.addGlyph(targetName); if (o.suffix) { tg.unicode = null; } }
      for (const [M, L] of Object.entries(made)) tg.layers[M] = L;
      done++;
    }
  });
  changed('font'); return { done, skipped: [...new Set(skipped)] };
}
export function initScaler() {
  window.__ffScaler = { runScale, stemsOf, factors, scaleLayer, openScaler };
  cmd('fScaler', 'Filter', 'Scale with Stem Compensation…', '', openScaler, { enabled: () => !!app.font && (curTab().type === 'font' ? app.fontSel.size > 0 : !!activeGlyphName()), syn: 'rmx scaler small caps superiors weight stems interpolate scale' });
}
