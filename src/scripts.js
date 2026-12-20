// Flyfont – Schriftsysteme in der Edit-Ansicht: Rechts-nach-links (Arabisch, Hebräisch …) und arabische
// Positionsformen beim Tippen (beh-ar → beh-ar.init/.medi/.fina, wenn die Glyphen da sind), wie in Glyphs.
// Die Textzeile speichert Glyphennamen; hier werden die Namen der Formen nach jeder Textänderung angepasst.
import { app, curTab, changed, onChange, cmd } from './app.js';
import { glyphInfo } from '../engine/fontbuilder.js';

const FORMS = ['init', 'medi', 'fina', 'isol'];
const inR = (u, a, b) => u >= a && u <= b;
export const isRTLChar = (u) => u != null && (inR(u, 0x0590, 0x08ff) || inR(u, 0xfb1d, 0xfdff) || inR(u, 0xfe70, 0xfeff) || inR(u, 0x10800, 0x10fff) || inR(u, 0x1e800, 0x1efff));
// Arabische Verbindungsart (vereinfachte Unicode-ArabicShaping-Tabelle): D beidseitig, R nur nach rechts, C verbindend (Tatweel), T durchsichtig (Zeichen), U keine
const R_CHARS = new Set([0x0622, 0x0623, 0x0624, 0x0625, 0x0627, 0x0629, 0x062f, 0x0630, 0x0631, 0x0632, 0x0648, 0x0671, 0x0672, 0x0673, 0x0675, 0x0676, 0x0677, 0x06c0, 0x06c3, 0x06c4, 0x06c5, 0x06c6, 0x06c7, 0x06c8, 0x06c9, 0x06ca, 0x06cb, 0x06cd, 0x06cf, 0x06d2, 0x06d3, 0x06d5, 0x06ee, 0x06ef, 0x0759, 0x075a, 0x075b, 0x076b, 0x076c, 0x0771, 0x0773, 0x0774, 0x0778, 0x0779]);
for (let u = 0x0688; u <= 0x0699; u++) R_CHARS.add(u);
const U_CHARS = new Set([0x0621, 0x0674, 0x06d4, 0x06dd]);
export function joiningType(u) {
  if (u == null) return 'U';
  if (u === 0x0640 || u === 0x200d) return 'C';
  if (inR(u, 0x0610, 0x061a) || inR(u, 0x064b, 0x065f) || u === 0x0670 || inR(u, 0x06d6, 0x06dc) || inR(u, 0x06df, 0x06e4) || inR(u, 0x06e7, 0x06e8) || inR(u, 0x06ea, 0x06ed) || inR(u, 0x08d3, 0x08ff)) return 'T';
  if (R_CHARS.has(u)) return 'R';
  if (U_CHARS.has(u)) return 'U';
  if (inR(u, 0x0620, 0x064a) || inR(u, 0x066e, 0x06d3) || inR(u, 0x06fa, 0x06fc) || u === 0x06ff || inR(u, 0x0750, 0x077f) || inR(u, 0x08a0, 0x08c9)) return 'D';
  return 'U';
}
const baseOf = (n) => { if (!n || n === '\n') return null; const i = n.lastIndexOf('.'); const suf = i > 0 ? n.slice(i + 1) : ''; return FORMS.includes(suf) ? n.slice(0, i) : n; };
function uniOf(n) { const b = baseOf(n); if (!b) return null; const g = app.font.glyph(b); if (g && g.unicode != null) return g.unicode; const inf = glyphInfo(b); return inf && inf.unicode != null ? inf.unicode : null; }

// Formen für eine ganze Textzeile berechnen: liefert neue Namensliste (gleiche Länge)
export function shapeText(text) {
  const T = text.map((n) => (n === '\n' ? 'U' : joiningType(uniOf(n))));
  const out = text.slice();
  const nb = (i, d) => { for (let k = i + d; k >= 0 && k < text.length; k += d) { if (text[k] === '\n') return 'U'; if (T[k] !== 'T') return T[k]; } return 'U'; };
  for (let i = 0; i < text.length; i++) {
    const t = T[i]; if (t !== 'D' && t !== 'R') continue;
    const prev = nb(i, -1), next = nb(i, 1);
    const joinPrev = prev === 'D' || prev === 'C'; const joinNext = t === 'D' && (next === 'D' || next === 'R' || next === 'C');
    const form = joinPrev && joinNext ? 'medi' : joinPrev ? 'fina' : joinNext ? 'init' : 'isol';
    const b = baseOf(text[i]); const want = b + '.' + form;
    out[i] = app.font.glyph(want) ? want : b;
  }
  return out;
}
export const textIsRTL = (text) => text.some((n) => n !== '\n' && isRTLChar(uniOf(n)));

// Nach jeder Änderung: Formen anpassen und Schreibrichtung automatisch setzen (bis man sie selbst umschaltet)
function onText() {
  const t = curTab(); if (!t || t.type !== 'edit' || !app.font || !t.text.length) return;
  if (t.rtlManual !== true) { const r = textIsRTL(t.text); if (!!t.rtl !== r) { t.rtl = r; changed('text'); } }
  if (app.settings.arabicForms === false) return;
  const s = shapeText(t.text); let diff = false; for (let i = 0; i < s.length; i++) if (s[i] !== t.text[i]) { t.text[i] = s[i]; diff = true; }
  if (diff) changed('text');
}

export function registerScripts() {
  onChange((what) => { if (what === 'text' || what === 'all' || what === 'tab') onText(); });
  const E = () => curTab() && curTab().type === 'edit';
  cmd('textRTL', 'View', 'Right to Left', '', () => { const t = curTab(); t.rtl = !t.rtl; t.rtlManual = true; changed('text'); }, { enabled: E, checked: () => !!(curTab() && curTab().rtl), syn: 'rtl writing direction arabic hebrew right left schreibrichtung' });
  cmd('arabicForms', 'View', 'Contextual Forms while Typing', '', () => { app.settings.arabicForms = app.settings.arabicForms === false; const t = curTab(); if (t && t.type === 'edit' && app.settings.arabicForms === false) for (let i = 0; i < t.text.length; i++) t.text[i] = baseOf(t.text[i]) || t.text[i]; changed('text'); }, { checked: () => app.settings.arabicForms !== false, syn: 'arabic init medi fina positional forms shaping' });
}

// Für die Edit-Ansicht: Zeilen bei RTL spiegeln (Zeile beginnt rechts am Ursprung)
export function mirrorRTL(items) {
  for (const it of items) it.x = -(it.x + it.w);
  items.end = { x: -items.end.x, y: items.end.y }; items.rtl = true; return items;
}
