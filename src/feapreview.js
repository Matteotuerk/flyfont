// Ductus – Features button in the edit view (like the one at the bottom left in Glyphs): apply GSUB features to the text line
// A small shaper on glyph names: single, alternate (first), ligature, chained context (with nested single/ligature) lookups.
import { feaVariants } from '../engine/feapre.js';
import { app, changed, curTab } from './app.js';
import * as GW from '../engine/fontbuilder.js';
import { feaGeo } from './decomp.js';
import { compileFeatures } from '../engine/otlayout.js';
import { tokenContext } from './featokens.js';
import { shapeHook, PH, phName } from './textline.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const FEA_NAMES = { aalt: 'Access All Alternates', afrc: 'Alternative Fractions', c2sc: 'Small Capitals From Capitals', calt: 'Contextual Alternates', case: 'Case-Sensitive Forms', ccmp: 'Glyph Composition/Decomposition', clig: 'Contextual Ligatures', cpsp: 'Capital Spacing', dlig: 'Discretionary Ligatures', dnom: 'Denominators', frac: 'Fractions', hist: 'Historical Forms', hlig: 'Historical Ligatures', liga: 'Standard Ligatures', lnum: 'Lining Figures', locl: 'Localized Forms', numr: 'Numerators', onum: 'Oldstyle Figures', ordn: 'Ordinals', ornm: 'Ornaments', pnum: 'Proportional Figures', rlig: 'Required Ligatures', salt: 'Stylistic Alternates', sinf: 'Scientific Inferiors', smcp: 'Small Capitals', subs: 'Subscript', sups: 'Superscript', swsh: 'Swash', titl: 'Titling', tnum: 'Tabular Figures', unic: 'Unicase', zero: 'Slashed Zero', curs: 'Cursive Positioning', init: 'Initial Forms', medi: 'Medial Forms', fina: 'Terminal Forms', isol: 'Isolated Forms', rclt: 'Required Contextual Alternates', rvrn: 'Required Variation Alternates' };
export const feaLabel = (t) => FEA_NAMES[t] || (/^ss\d\d$/.test(t) ? 'Stylistic Set ' + (+t.slice(2)) : /^cv\d\d$/.test(t) ? 'Character Variant ' + (+t.slice(2)) : t);

// ---- compile once per font state ----
let cache = { key: null, c: null, err: null };
function fullCode(p, names) {
  const user = feaVariants(p.features || '')[0]; const auto = p.autoFeatures !== false ? GW.autoFeaCode(names, user, null, { ...GW.autoFeaOpts(p), geo: app.font ? feaGeo(app.font) : null }) : { code: '', inserts: {} };
  const body = user.replace(/feature\s+(\w{4})\s*\{([\s\S]*?)\}\s*\1\s*;/g, (m, tag, b) => (auto.inserts && auto.inserts[tag] && /#\s*automatic code/i.test(b) ? 'feature ' + tag + ' {' + b.replace(/#\s*automatic code[^\n]*/i, auto.inserts[tag]) + '} ' + tag + ';' : m));
  return (auto.code || '') + '\n' + body;
}
export function compiled() {
  const p = app.font.project; const names = app.font.glyphs.map((g) => g.name);
  const key = names.length + '|' + names.join(' ').length + '|' + (p.features || '') + '|' + (p.autoFeatures !== false);
  if (cache.key === key) return cache.c;
  cache.key = key; cache.c = null; cache.err = null;
  try { let code = fullCode(p, names); if (/\$/.test(code)) code = GW.expandTokens(code, tokenContext()); /* Tokens einsetzen wie beim Export */ cache.c = compileFeatures(code, { glyphNames: names, normalize: GW.normalizeName, warnings: [] }); } catch (e) { cache.err = e.message; }
  return cache.c;
}
export function gsubTags() { const c = compiled(); if (!c) return []; return [...new Set(c.feats.filter((f) => f.table === 'GSUB').map((f) => f.tag))].filter((t) => !['aalt', 'ccmp', 'locl', 'rvrn'].includes(t)).sort(); }
export const hasLocl = () => { const c = compiled(); return !!c && c.feats.some((f) => f.table === 'GSUB' && f.tag === 'locl'); };
/* Schrift/Sprache-Paare aus dem Feature-Code (languagesystem) */
export function langSystems() { const c = compiled(); if (!c) return []; const seen = new Map(); for (const f of c.feats) if (f.script) { const sc = f.script.trim(), lg = (f.lang || 'dflt').trim(); const k = sc + '/' + lg; if (!seen.has(k)) seen.set(k, [sc, lg]); } return [...seen.values()]; }

// ---- shaping ----
const inCls = (cls, g) => (Array.isArray(cls) ? cls.includes(g) : cls === g);
function applyLookup(c, lk, seq) { // seq: [{name, src}] → new seq
  if (!lk) return seq;
  const k = lk.kind; const out = []; let i = 0;
  const single = (lk2, g) => { for (const r of lk2.rules) if (r[0] === g) return lk2.kind === 3 ? (r[1][0] || g) : r[1]; return null; };
  while (i < seq.length) {
    const g = seq[i];
    if (g.name === '\n') { out.push(g); i++; continue; }
    if (k === 1 || k === 3) { const n = single(lk, g.name); out.push(n ? { ...g, name: n } : g); i++; continue; }
    if (k === 4) { let best = null; for (const [parts, lig] of lk.rules) { if (!parts || parts.some((x) => !x) || !lig) continue; if (parts.every((x, j) => seq[i + j] && seq[i + j].name === x) && (!best || parts.length > best[0].length)) best = [parts, lig]; }
      if (best) { out.push({ name: best[1], src: g.src, swallow: seq.slice(i + 1, i + best[0].length).map((x) => x.src).concat(...seq.slice(i, i + best[0].length).map((x) => x.swallow || [])) }); i += best[0].length; continue; }
      out.push(g); i++; continue; }
    if (k === 6) { let done = false;
      for (const r of lk.rules) { const n = r.input.length; if (i + n > seq.length) continue;
        if (!r.input.every((cls, j) => inCls(cls, seq[i + j].name))) continue;
        if (r.back.length > out.length || !r.back.every((cls, j) => inCls(cls, out[out.length - r.back.length + j].name))) continue;
        if (!r.ahead.every((cls, j) => seq[i + n + j] && inCls(cls, seq[i + n + j].name))) continue;
        let part = seq.slice(i, i + n);
        for (const [pos, ref] of r.records || []) { const subs = ref.lookup ? [ref.lookup] : ((c.named || {})[ref.name] || []).map((x) => c.L.GSUB[x.idx]);
          for (const s of subs) { if (!s) continue; const before = part.slice(0, pos), rest = applyLookup(c, s, part.slice(pos)); part = before.concat(rest); } }
        out.push(...part); i += n; done = true; break; }
      if (!done) { out.push(g); i++; } continue; }
    out.push(g); i++; // multiple (2), reverse (8): left as they are in the preview
  }
  return out;
}
// sys = [script, lang] (Handbuch: Localized Forms mit Schrift und Sprache unten im Menü); ohne Angabe DFLT/latn mit dflt
export function shape(names, tags, sys) {
  const c = compiled(); let seq = names.map((name, src) => ({ name, src })); if (!c || !tags.length) return seq;
  const want = new Set(['ccmp', 'rlig', 'rclt', ...tags]);
  const okSys = sys && sys[0] ? (f) => (f.script || '').trim() === sys[0] && (f.lang || 'dflt').trim() === (sys[1] || 'dflt') : (f) => (f.script === 'DFLT' || f.script === 'latn' || !f.script) && (f.lang === 'dflt' || !f.lang);
  const idx = new Set(); for (const f of c.feats) if (f.table === 'GSUB' && want.has(f.tag) && okSys(f)) for (const r of f.lookups) idx.add(r.idx);
  for (const i of [...idx].sort((a, b) => a - b)) seq = applyLookup(c, c.L.GSUB[i], seq);
  return seq;
}
// source index → displayed glyph name (null = part of a ligature shown at an earlier index)
const memo = new WeakMap();
shapeHook.fn = (t) => {
  const tags = t.fea || []; if (!tags.length) return null;
  const names = t.text.map((n) => (n === PH ? phName(t) : n)); const key = names.join('\u0001') + '|' + tags.join(',') + '|' + (t.feaSys || []).join('/') + '|' + cache.key + '|' + (app.font.project.features || '').length;
  const m = memo.get(t); if (m && m.key === key && cache.key) return m.map;
  const seq = shape(names, tags, t.feaSys); const map = {};
  for (const g of seq) { map[g.src] = g.name; for (const s of g.swallow || []) map[s] = null; }
  memo.set(t, { key, map }); return map;
};

// ---- the button and its popup ----
export function initFeatureButton() {
  const sw = document.getElementById('masterSwitch'); if (!sw || document.getElementById('btnFeatures')) return;
  const b = document.createElement('button'); b.className = 'chip'; b.id = 'btnFeatures'; b.textContent = 'Features'; b.dataset.tip = 'Show the text with OpenType features (stylistic sets, small caps, figures …)';
  sw.after(b); b.onclick = (e) => { e.stopPropagation(); togglePop(); };
  /* offenes Menü: getippte Buchstaben wählen einen Eintrag (wie Glyphs), Pfeile, Enter/Leertaste schaltet, Esc schließt; nichts geht an Text oder Werkzeuge */
  let typed = '', typedT = 0;
  document.addEventListener('keydown', (e) => { const p = document.getElementById('feaPop'); if (!p || p.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const labs = [...p.querySelectorAll('label.chk')]; if (!labs.length) return; let cur = labs.findIndex((l) => l.classList.contains('kbd'));
    const mark = (i) => { labs.forEach((l, k) => l.classList.toggle('kbd', k === i)); if (labs[i]) labs[i].scrollIntoView({ block: 'nearest' }); };
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.key === 'Escape') { p.hidden = true; return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { mark(Math.max(0, Math.min(labs.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1)))); return; }
    if ((e.key === 'Enter' || e.key === ' ') && cur >= 0) { const i = labs[cur].querySelector('input'); i.checked = !i.checked; i.dispatchEvent(new Event('change', { bubbles: true })); const L2 = [...p.querySelectorAll('label.chk')]; if (L2[cur]) L2[cur].classList.add('kbd'); return; }
    if (e.key.length === 1) { const now = Date.now(); typed = (now - typedT < 1000 ? typed : '') + e.key.toLowerCase(); typedT = now; const i = labs.findIndex((l) => (typed === '-' && l.querySelector('input').dataset.fea === '') /* L072: „-“ wählt den Alle-aus-Eintrag wie in Glyphs */ || l.textContent.trim().toLowerCase().startsWith(typed) || (l.querySelector('input').dataset.fea || '').startsWith(typed)); if (i >= 0) mark(i); }
  }, true);
  document.addEventListener('pointerdown', (e) => { const p = document.getElementById('feaPop'); if (p && !p.hidden && !p.contains(e.target) && e.target !== b) p.hidden = true; });
}
export function updateFeatureButton() { const b = document.getElementById('btnFeatures'); if (!b) return; const t = curTab(); const n = t && t.type === 'edit' ? (t.fea || []).length : 0; b.classList.toggle('on', n > 0); b.textContent = n ? (t.fea.length > 4 ? t.fea.slice(0, 4).join(' ') + ' …' : t.fea.join(' ')) : 'Features'; b.title = n ? t.fea.join(', ') : ''; }
function togglePop() {
  let pop = document.getElementById('feaPop'); const b = document.getElementById('btnFeatures');
  if (!pop) { pop = document.createElement('div'); pop.id = 'feaPop'; pop.className = 'feaPop'; document.body.appendChild(pop);
    pop.addEventListener('change', (e) => { const t = curTab(); if (!t || t.type !== 'edit') return;
      if (e.target.id === 'feaSys') { t.feaSys = e.target.value ? e.target.value.split('/') : null; renderPop(); changed('text'); return; }
      const tag = e.target.dataset.fea; if (tag === '') t.fea = []; else { const s = new Set(t.fea || []); if (e.target.checked) s.add(tag); else s.delete(tag); t.fea = [...s].sort(); } renderPop(); changed('text'); }); }
  if (!pop.hidden && pop.innerHTML) { pop.hidden = true; return; }
  renderPop(); const r = b.getBoundingClientRect(); pop.style.left = r.left + 'px'; pop.style.bottom = (window.innerHeight - r.top + 6) + 'px'; pop.hidden = false;
}
function renderPop() {
  const pop = document.getElementById('feaPop'); const t = curTab(); const on = new Set((t && t.fea) || []); const tags = gsubTags();
  const ssN = Object.assign({}, app.font.project.ssNames || {}, (compiled() || {}).ssNames || {});
  pop.innerHTML = '<div class="feaHead">Features in the text line</div>' + (cache.err && cache.err !== 'tokens' ? '<div class="hint warn">Feature code has an error: ' + esc(cache.err) + '</div>' : '') +
    '<label class="chk"><input type="checkbox" data-fea=""' + (on.size ? '' : ' checked') + '> Default (no extra features)</label>' +
    (tags.length ? tags.map((tg) => '<label class="chk"><input type="checkbox" data-fea="' + tg + '"' + (on.has(tg) ? ' checked' : '') + '> ' + esc(ssN[tg] || feaLabel(tg)) + ' <span class="muted">' + tg + '</span></label>').join('') : '<div class="hint">This font has no substitution features yet.</div>') +
    (hasLocl() ? '<label class="chk"><input type="checkbox" data-fea="locl"' + (on.has('locl') ? ' checked' : '') + '> ' + esc(feaLabel('locl')) + ' <span class="muted">locl</span></label>' : '') +
    (() => { const L = langSystems().filter(([sc]) => sc !== 'DFLT'); if (!L.length) return ''; const cur = ((t && t.feaSys) || []).join('/');
      return '<div class="feaSysRow"><span>Script / Language</span><select id="feaSys"><option value="">Default</option>' + L.map(([sc, lg]) => '<option value="' + sc + '/' + lg + '"' + (cur === sc + '/' + lg ? ' selected' : '') + '>' + esc(sc + ' · ' + lg) + '</option>').join('') + '</select></div>'; })();
  updateFeatureButton();
}
