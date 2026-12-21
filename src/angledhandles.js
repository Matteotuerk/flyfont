// Ductus – View › Show Angled Handles (Arbeitsweise wie das bekannte gleichnamige Plug-in, eigene Umsetzung):
// Nur Anzeige. Färbt Griffe und Geraden, die fast, aber nicht ganz waagrecht/senkrecht sind (0,1°–8°, einstellbar),
// und markiert doppelte Punkte, Griffe der Länge 0 (nur ein Griff am Segment eingezogen) und gekreuzte Griffe.
import { app, cmd, cmdById, changed, saveSettings } from './app.js';

const EPS = 0.01;
const same = (a, b) => Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;
export const angledRange = () => { const o = app.settings.angledRange || {}; return { min: o.min ?? 0.1, max: o.max ?? 8 }; };
// Abweichung von der nächsten Achse in Grad (0 = genau waagrecht/senkrecht)
export function axisOff(v) { const ang = Math.abs(Math.atan2(v[1], v[0]) * 180 / Math.PI) % 90; return Math.min(ang, 90 - ang); }
// Schnitt zweier Strecken (ohne gemeinsame Endpunkte)
function cross(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]]; const den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}
// Alle Auffälligkeiten einer Ebene: { kind: 'handle'|'line'|'dup'|'zero'|'cross', a, b?, at, off? }
export function angledIssues(L) {
  const out = []; if (!L) return out; const { min, max } = angledRange();
  const chk = (kind, a, b) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) return; const off = axisOff([b[0] - a[0], b[1] - a[1]]); if (off >= min - 1e-9 && off <= max + 1e-9) out.push({ kind, a, b, at: b, off }); };
  for (const P of L.paths || []) {
    const n = P.pts.length;
    for (let i = 0; i < n; i++) {
      if (!P.closed && i === n - 1) break;
      const A = P.pts[i], B = P.pts[(i + 1) % n]; const h1 = !same(A.r, A.a), h2 = !same(B.l, B.a);
      if (same(A.a, B.a) && n > 1 && (P.closed || i < n - 1) && !(h1 || h2)) out.push({ kind: 'dup', at: B.a });
      if (h1 || h2) {
        if (h1) chk('handle', A.a, A.r); if (h2) chk('handle', B.a, B.l);
        if (h1 !== h2) out.push({ kind: 'zero', at: h1 ? B.a : A.a });
        if (h1 && h2) { const x = cross(A.a, A.r, B.a, B.l); if (x) out.push({ kind: 'cross', at: x, a: A.r, b: B.l }); }
      } else if (!same(A.a, B.a)) chk('line', A.a, B.a);
    }
  }
  return out;
}
const COL = { handle: '#e0559a', line: '#e0559a', dup: '#d9822b', zero: '#d9822b', cross: '#c23b3b' };
export function drawAngled(ctx, L, T) {
  if (!app.settings.showAngled) return; const is = angledIssues(L); if (!is.length) return;
  ctx.save(); ctx.font = '9.5px system-ui, sans-serif'; ctx.textBaseline = 'middle';
  for (const e of is) {
    const p = T(e.at); ctx.strokeStyle = COL[e.kind]; ctx.fillStyle = COL[e.kind];
    if (e.kind === 'handle' || e.kind === 'line') {
      const a = T(e.a), b = T(e.b); ctx.lineWidth = e.kind === 'line' ? 3 : 2.4; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.globalAlpha = 1;
      const m = e.kind === 'line' ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : b; const txt = (Math.round(e.off * 10) / 10).toLocaleString('en') + '°';
      const w = ctx.measureText(txt).width + 6; ctx.fillStyle = 'rgba(253,236,245,0.95)'; ctx.fillRect(m[0] + 6, m[1] - 15, w, 12); ctx.fillStyle = '#b02f72'; ctx.fillText(txt, m[0] + 9, m[1] - 9);
    } else if (e.kind === 'dup' || e.kind === 'zero') {
      ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p[0], p[1], e.kind === 'dup' ? 9 : 7, 0, Math.PI * 2); ctx.stroke();
      if (e.kind === 'zero') { ctx.beginPath(); ctx.arc(p[0], p[1], 2, 0, Math.PI * 2); ctx.fill(); }
    } else { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p[0] - 5, p[1] - 5); ctx.lineTo(p[0] + 5, p[1] + 5); ctx.moveTo(p[0] + 5, p[1] - 5); ctx.lineTo(p[0] - 5, p[1] + 5); ctx.stroke(); }
  }
  ctx.restore();
}
export function initAngled() {
  window.__ffAngled = { angledIssues, axisOff };
  const run = () => { app.settings.showAngled = !app.settings.showAngled; saveSettings(); changed('view'); };
  if (!cmdById.get('showAngled')) cmd('showAngled', 'View', 'Show Angled Handles', '', run, { checked: () => !!app.settings.showAngled, syn: 'angled handles almost horizontal vertical crossed zero handles duplicate points check' });
}
