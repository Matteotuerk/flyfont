// Ductus – Settings › Sharing › Enable External Preview: das aktuelle Edit-Bild als SVG an den kleinen Vorschau-Server
// der Windows-App (main.rs preview_*). Telefon/Tablet im selben Netz öffnet die Adresse und gibt den Code ein.
import { app, onChange, curTab, saveSettings, toast } from './app.js';

const T = () => window.__TAURI__ && window.__TAURI__.core;
const st = { url: '', pin: '', devices: 0, content: null }; /* content: anderer Inhalt für den Server (TT-Hinting-Vorschau, ttwebpreview.js) */
const newPin = () => String(Math.floor(1000 + Math.random() * 9000));

/* SVG der aktuellen Textzeile (bzw. der Glyphenauswahl in der Übersicht) im aktuellen Master */
export function previewSVG() {
  const f = app.font; if (!f) return '<svg xmlns="http://www.w3.org/2000/svg"/>';
  const t = curTab(); let names = t && t.type === 'edit' ? (t.text || []).slice(0, 400) : [...app.fontSel].slice(0, 60); if (!names.length) names = f.glyphs.slice(0, 30).map((g) => g.name);
  const upm = +f.project.unitsPerEm || 1000, m = app.master; const lines = [[]]; for (const n of names) { if (n === '\n') lines.push([]); else lines[lines.length - 1].push(n); }
  let d = '', W = 0; const lh = upm * 1.3;
  lines.forEach((ln, li) => { let x = 0; const by = (li + 1) * lh - upm * 0.3;
    for (const n of ln) { const L = f.layer(n, m); if (!L) { x += upm * 0.3; continue; }
      for (const P of f.flatPaths(n, m)) { const pts = P.pts; if (!pts.length) continue; const X = (q) => (x + q[0]).toFixed(1), Y = (q) => (by - q[1]).toFixed(1);
        d += 'M' + X(pts[0].a) + ' ' + Y(pts[0].a); const N = pts.length; for (let i = 1; i <= (P.closed ? N : N - 1); i++) { const a = pts[(i - 1) % N], b = pts[i % N]; const curve = a.r[0] !== a.a[0] || a.r[1] !== a.a[1] || b.l[0] !== b.a[0] || b.l[1] !== b.a[1]; d += curve ? 'C' + X(a.r) + ' ' + Y(a.r) + ' ' + X(b.l) + ' ' + Y(b.l) + ' ' + X(b.a) + ' ' + Y(b.a) : 'L' + X(b.a) + ' ' + Y(b.a); } if (P.closed) d += 'Z'; }
      x += +L.width || 0; } W = Math.max(W, x); });
  const H = lines.length * lh; const pad = upm * 0.15;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (-pad) + ' 0 ' + (W + 2 * pad) + ' ' + H + '" preserveAspectRatio="xMidYMid meet"><path d="' + d + '" fill="#1d2a44" fill-rule="nonzero"/></svg>';
}
let timer = 0;
function push() { if (!st.url || !T()) return; clearTimeout(timer); timer = setTimeout(() => { Promise.resolve(st.content ? st.content() : previewSVG()).then((svg) => T().invoke('preview_push', { svg })).catch(() => {}); }, st.content ? 1200 : 250); }
export async function toggle(on) {
  if (!T()) { toast('External Preview needs the Ductus app for Windows.', 'info'); return st; }
  if (on) { st.pin = app.settings.previewPin || (app.settings.previewPin = newPin()); saveSettings(); try { st.url = await T().invoke('preview_start', { pin: st.pin }); push(); } catch (e) { toast('External Preview: ' + (e.message || e), 'warn'); app.settings.externalPreview = false; saveSettings(); } }
  else { st.url = ''; await T().invoke('preview_stop').catch(() => {}); }
  return st;
}
async function reset() { if (!T()) return st; st.pin = app.settings.previewPin = newPin(); saveSettings(); await T().invoke('preview_reset', { pin: st.pin }).catch(() => {}); st.devices = 0; return st; }
export function initShare() {
  window.__ffShare = { state: () => st, toggle, reset, previewSVG, push };
  onChange(() => push());
  if (app.settings.externalPreview && T()) toggle(true);
  if (T()) setInterval(async () => { if (st.url) st.devices = await T().invoke('preview_devices').catch(() => st.devices); }, 5000);
}
