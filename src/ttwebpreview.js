// Ductus – „Show Preview Address…“ (Handbuch, TrueType Instructor › Web Preview): die gehintete TTF als Webschrift auf einer Vorschauseite,
// damit ein Browser unter Windows sie mit echtem TrueType-Hinting zeichnet. Windows-App: über den Vorschau-Server (share.js, main.rs preview_*),
// Adresse + Code im Dialog mit „Copy“. Web-Version: kein Server möglich → dieselbe Seite in einem neuen Browser-Tab.
import { app, curTab, toast } from './app.js';
import { dialog } from './main.js';
import { exportFonts } from './io.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
/* gehintete TTF des aktuellen Masters (wie die Hinting-Vorschau im Instructor) */
export async function hintedTTF() {
  const ex = exportFonts({ ttf: true, hinting: true, flavor: 'ttf' }); const files = (await ex.files) || ex.files || []; const f = files.find((x) => /\.ttf$/i.test(x.name)); if (!f) return null;
  const bytes = new Uint8Array(f.data || f.bytes); const T = window.__ffTTI; try { const o = T && T.instructTTF ? T.instructTTF(bytes, app.master) : null; return o && o.bytes ? o.bytes : bytes; } catch (e) { return bytes; }
}
/* Text der aktuellen Zeile als Zeichen (Glyphen ohne Unicode fallen weg) */
function sampleText() { const t = curTab(); const names = t && t.type === 'edit' ? t.text || [] : [...(app.fontSel || [])];
  let s = ''; for (const n of names) { if (n === '\n') { s += ' '; continue; } const g = app.font.glyph(n); const u = g && (g.unicodes || [])[0]; if (u) s += String.fromCodePoint(parseInt(u, 16)); }
  return s.trim() || 'Hamburgefonstiv'; }
const SIZES = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 28, 32, 36, 40];
/* Inhalt der Seite: @font-face + Wasserfall (px wie der Wasserfall im Instructor) */
export async function previewHTML() {
  const ttf = await hintedTTF(); if (!ttf) return '<p>No TrueType font could be built.</p>'; const txt = esc(sampleText()); const fam = 'DuctusHinted' + Date.now();
  return '<div style="position:absolute;inset:0;overflow:auto;background:#fff;color:#111;padding:16px 20px;font:12px system-ui,sans-serif"><style>@font-face{font-family:' + fam + ';src:url(data:font/ttf;base64,' + b64(ttf) + ') format("truetype")}.w{font-family:' + fam + ';white-space:nowrap;line-height:1.25}.s{color:#7a8aa8;display:inline-block;width:3.2em;font:11px system-ui,sans-serif}</style>' +
    '<div style="color:#4b5b78;margin-bottom:8px">' + esc((app.font.project.familyName || 'Font') + ' – ' + app.master + ' – TrueType hinting as rendered by this browser') + '</div>' +
    SIZES.map((px) => '<div class="w" style="font-size:' + px + 'px"><span class="s">' + px + ' px</span>' + txt + '</div>').join('') + '</div>';
}
const T = () => window.__TAURI__ && window.__TAURI__.core;
export async function showPreviewAddress() {
  const S = window.__ffShare;
  if (T() && S) { const st = S.state(); st.content = previewHTML; if (!st.url) await S.toggle(true); else S.push(); const st2 = S.state();
    if (!st2.url) return; const r = await dialog('Web Preview', '<p>Open this address in a browser on a Windows computer or another device in the same network:</p><p><input id="twpUrl" readonly value="' + esc(st2.url) + '" style="width:100%"></p><p>Code: <b>' + esc(st2.pin) + '</b></p>', [{ label: 'Stop' , value: 'stop' }, { label: 'Copy', value: 'copy' }, { label: 'OK', primary: true, value: 'ok' }]);
    if (r === 'copy') { try { await navigator.clipboard.writeText(st2.url); toast('Address copied.', 'ok', 1500); } catch (e) { /* ohne Zwischenablage */ } }
    if (r === 'stop') { st.content = null; if (!app.settings.externalPreview) await S.toggle(false); else S.push(); }
    return; }
  /* Web-Version: Seite in neuem Tab (der Browser zeichnet die Schrift mit seinem eigenen TrueType-Hinting) */
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Ductus Hinting Preview</title></head><body style="margin:0">' + (await previewHTML()) + '</body></html>';
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' })); window.__ffTTWebLast = url; const w = window.open(url, '_blank');
  if (!w) toast('The browser blocked the preview tab. Allow pop-ups for Ductus.', 'warn', 4000); else toast('Hinting preview opened in a new tab. Windows browsers apply the TrueType instructions.', 'ok', 3000);
}
export function initTTWebPreview() {
  window.__ffTTWeb = { previewHTML, hintedTTF, show: showPreviewAddress };
}
