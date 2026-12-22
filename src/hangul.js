// Ductus – Hangeul: Silben aus Jamo-Komponenten bauen (wie Create Composite in Glyphs), mit Regeln für Jamo-Varianten
// statt Handarbeit je Silbe: Anfangskonsonant je nach Vokalform (senkrecht/waagrecht/gemischt) und Schlusskonsonant,
// Vokal je nachdem ob ein Schlusskonsonant folgt, Schlusskonsonant je nach Vokalform. Fehlt eine Variante, nimmt Ductus
// die Grundform. Jamo-Namen nach Unicode (uni1100 …), Varianten mit Endungen, z. B. uni1100.horz.f.
import { app, editFont, cmd, toast, saveSettings } from './app.js';
import { dialog } from './main.js';
import { hangulKeyOf } from './hangulgroups.js';

const $ = (s) => document.querySelector(s);
const hex = (u) => u.toString(16).toUpperCase().padStart(4, '0');
export const L0 = 0x1100, V0 = 0x1161, T0 = 0x11a7, S0 = 0xac00; // T0+1 = erster Schlusskonsonant
const VERT = new Set([0, 1, 2, 3, 4, 5, 6, 7, 20]), HORZ = new Set([8, 12, 13, 17, 18]);
export const vowelType = (v) => (VERT.has(v) ? 'vert' : HORZ.has(v) ? 'horz' : 'mix');
export const isSyllable = (u) => u >= S0 && u <= 0xd7a3;
export function decompose(u) { const s = u - S0; return { l: Math.floor(s / 588), v: Math.floor((s % 588) / 28), t: s % 28 }; }
export const jamoName = (kind, i) => 'uni' + hex(kind === 'l' ? L0 + i : kind === 'v' ? V0 + i : T0 + i);

// Komponenten einer Silbe mit Variantenwahl (has = Name vorhanden?)
export function syllableRecipe(u, has) {
  const { l, v, t } = decompose(u); const vt = vowelType(v); const f = t > 0;
  const pick = (base, ...sufs) => { for (const s of sufs) if (has(base + s)) return base + s; return base; };
  const parts = [pick(jamoName('l', l), '.' + vt + (f ? '.f' : ''), '.' + vt), pick(jamoName('v', v), f ? '.f' : '')];
  if (f) parts.push(pick(jamoName('t', t), '.' + vt));
  return parts;
}
// alle Jamo (Grundformen) als leere Glyphen mit Unicode anlegen
export function jamoList() { const out = []; for (let i = 0; i < 19; i++) out.push(L0 + i); for (let i = 0; i < 21; i++) out.push(V0 + i); for (let i = 1; i < 28; i++) out.push(T0 + i); return out; }

export function buildSyllables(codes, { replace = false } = {}) {
  const f = app.font; let made = 0, skipped = 0; const missing = new Set();
  editFont('Hangul Syllables', (F) => {
    const has = (n) => !!F.glyph(n);
    const upm = +F.project.unitsPerEm || 1000;
    for (const u of codes) {
      const name = 'uni' + hex(u); let recipe = syllableRecipe(u, has); let keyComps = null;
      { /* Hangul Composition Groups: Glyphen einer Gruppe übernehmen Varianten-Endungen und Lage der Komponenten der Schlüsselglyphe */
        const kn = hangulKeyOf(F.project, name); const kg = kn && kn !== name && F.glyph(kn);
        if (kg) { const kc = (kg.layers[F.masters[0]] || {}).components || []; if (kc.length === recipe.length) { const alt = recipe.map((r, i) => r.split('.')[0] + (kc[i].ref.includes('.') ? kc[i].ref.slice(kc[i].ref.indexOf('.')) : ''));
          if (alt.every(has)) { recipe = alt; keyComps = (m) => (kg.layers[m] || kg.layers[F.masters[0]]).components; } } } }
      for (const r of recipe) if (!has(r)) missing.add(r.split('.')[0]);
      if (recipe.some((r) => !has(r))) { skipped++; continue; }
      let g = F.glyph(name); if (g && !replace) { skipped++; continue; }
      if (!g) g = F.addGlyph(name); g.unicode = u;
      for (const m of F.masters) { const L = g.layers[m]; const w0 = (F.layer(recipe[0], m) || {}).width; L.paths = []; L.components = recipe.map((ref, i) => { const kc = keyComps && (keyComps(m) || [])[i]; return kc ? { ...JSON.parse(JSON.stringify(kc)), ref } : { ref, x: 0, y: 0 }; }); L.width = upm; void w0; }
      made++;
    }
    F.reindex();
  });
  return { made, skipped, missing: [...missing] };
}
function codesFrom(mode, text) {
  if (mode === 'text') return [...new Set([...(text || '')].map((c) => c.codePointAt(0)).filter(isSyllable))];
  const out = []; for (let u = S0; u <= 0xd7a3; u++) out.push(u); return out;
}
async function syllablesDlg() {
  const st = Object.assign({ mode: 'text', text: '한글 글꼴', replace: false }, app.settings.hangul || {});
  const body = '<div class="ocGrid"><label>Syllables</label><select id="hgM"><option value="text"' + (st.mode === 'text' ? ' selected' : '') + '>Those in this text</option><option value="all"' + (st.mode === 'all' ? ' selected' : '') + '>All 11,172 (where the jamo exist)</option></select>' +
    '<label>Text</label><textarea id="hgT" rows="3" style="width:100%">' + st.text.replace(/</g, '&lt;') + '</textarea><span></span><label class="ocChk"><input type="checkbox" id="hgR"' + (st.replace ? ' checked' : '') + '> Rebuild syllables that already exist</label></div>' +
    '<p class="ocHint">Each syllable becomes a glyph made of jamo components (uni1100…, uni1161…, uni11A8…), drawn in place. Variants are picked by rule when they exist: initial consonant <b>.vert / .horz / .mix</b> by vowel shape, plus <b>.f</b> with a final consonant; vowel <b>.f</b> with a final; final consonant <b>.vert / .horz / .mix</b>. Glyph › Hangul Jamo adds the base jamo.</p>';
  const r = await dialog('Hangul Syllables', body, [{ label: 'Cancel' }, { label: 'Build', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const o = { mode: $('#hgM').value, text: $('#hgT').value, replace: $('#hgR').checked }; app.settings.hangul = o; saveSettings();
  const res = buildSyllables(codesFrom(o.mode, o.text), o);
  toast(res.made + ' syllable(s) built' + (res.skipped ? ', ' + res.skipped + ' skipped' : '') + (res.missing.length ? '. Missing jamo: ' + res.missing.slice(0, 12).join(' ') + (res.missing.length > 12 ? ' …' : '') : '') + '.', res.missing.length ? 'warn' : 'ok', 7000);
}
function addJamo() {
  let n = 0; editFont('Hangul Jamo', (F) => { for (const u of jamoList()) { const name = 'uni' + hex(u); if (F.glyph(name)) continue; const g = F.addGlyph(name); g.unicode = u; for (const m of F.masters) g.layers[m].width = +F.project.unitsPerEm || 1000; n++; } F.reindex(); });
  toast(n + ' jamo glyph(s) added (19 initial, 21 vowel, 27 final consonants). Draw them in their place in the syllable square; variants get endings like .horz or .f.', 'ok', 6000);
}
export function registerHangul() {
  cmd('hangulJamo', 'Glyph', 'Hangul Jamo', '', addJamo, { enabled: () => !!app.font, syn: 'korean hangeul jamo choseong jungseong jongseong add glyphs' });
  cmd('hangulSyllables', 'Glyph', 'Hangul Syllables…', '', syllablesDlg, { enabled: () => !!app.font, syn: 'korean hangeul syllables compose composite build variants rules' });
}
if (typeof window !== 'undefined') window.__ffHangul = { buildSyllables };
