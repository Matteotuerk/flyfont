// Ductus – weitere Custom Parameters mit Export-Wirkung (Handbuch-Abgleich G2)
// prepParams: vor dem Bauen am Projekt; postParams: danach an den fertigen Tabellen.
import { readTables, writeTables, interpolateRaw } from './fontbuilder.js';
import * as opentype from 'opentype.js';
import { charFromName } from './names.js';

const on = (v) => v !== undefined && v !== null && v !== false && v !== 0 && v !== '0' && String(v).toLowerCase() !== 'false';
function cp(project, name) { const x = (project.customParams || []).find((c) => c && c.name === name && !c.disabled); return x ? x.value : undefined; }
// Master-Parameter (z. B. vhea-Werte) – erster Master, der ihn hat, sonst Schrift
function mp(project, name) {
  for (const m of project.masters || []) { const l = m.customParams || (project.masterParams || {})[m.name] || []; const x = l.find((c) => c && c.name === name && !c.disabled); if (x) return x.value; }
  return cp(project, name);
}

// Arabische Präsentationsformen (Unicode-Zerlegung <initial>/<medial>/<final>): Form-Code, i/m/f, Grund-Code
const APF = 'FE82f0622 FE84f0623 FE86f0624 FE88f0625 FE8Af0626 FE8Bi0626 FE8Cm0626 FE8Ef0627 FE90f0628 FE91i0628 FE92m0628 FE94f0629 FE96f062A FE97i062A FE98m062A FE9Af062B FE9Bi062B FE9Cm062B FE9Ef062C FE9Fi062C FEA0m062C FEA2f062D FEA3i062D FEA4m062D FEA6f062E FEA7i062E FEA8m062E FEAAf062F FEACf0630 FEAEf0631 FEB0f0632 FEB2f0633 FEB3i0633 FEB4m0633 FEB6f0634 FEB7i0634 FEB8m0634 FEBAf0635 FEBBi0635 FEBCm0635 FEBEf0636 FEBFi0636 FEC0m0636 FEC2f0637 FEC3i0637 FEC4m0637 FEC6f0638 FEC7i0638 FEC8m0638 FECAf0639 FECBi0639 FECCm0639 FECEf063A FECFi063A FED0m063A FED2f0641 FED3i0641 FED4m0641 FED6f0642 FED7i0642 FED8m0642 FEDAf0643 FEDBi0643 FEDCm0643 FEDEf0644 FEDFi0644 FEE0m0644 FEE2f0645 FEE3i0645 FEE4m0645 FEE6f0646 FEE7i0646 FEE8m0646 FEEAf0647 FEEBi0647 FEECm0647 FEEEf0648 FEF0f0649 FEF2f064A FEF3i064A FEF4m064A FB51f0671 FB53f067B FB54i067B FB55m067B FB57f067E FB58i067E FB59m067E FB5Bf0680 FB5Ci0680 FB5Dm0680 FB5Ff067A FB60i067A FB61m067A FB63f067F FB64i067F FB65m067F FB67f0679 FB68i0679 FB69m0679 FB6Bf06A4 FB6Ci06A4 FB6Dm06A4 FB6Ff06A6 FB70i06A6 FB71m06A6 FB73f0684 FB74i0684 FB75m0684 FB77f0683 FB78i0683 FB79m0683 FB7Bf0686 FB7Ci0686 FB7Dm0686 FB7Ff0687 FB80i0687 FB81m0687 FB83f068D FB85f068C FB87f068E FB89f0688 FB8Bf0698 FB8Df0691 FB8Ff06A9 FB90i06A9 FB91m06A9 FB93f06AF FB94i06AF FB95m06AF FB97f06B3 FB98i06B3 FB99m06B3 FB9Bf06B1 FB9Ci06B1 FB9Dm06B1 FB9Ff06BA FBA1f06BB FBA2i06BB FBA3m06BB FBA5f06C0 FBA7f06C1 FBA8i06C1 FBA9m06C1 FBABf06BE FBACi06BE FBADm06BE FBAFf06D2 FBB1f06D3 FBD4f06AD FBD5i06AD FBD6m06AD FBD8f06C7 FBDAf06C6 FBDCf06C8 FBDFf06CB FBE1f06C5 FBE3f06C9 FBE5f06D0 FBE6i06D0 FBE7m06D0 FBE8i0649 FBE9m0649 FBFDf06CC FBFEi06CC FBFFm06CC';
// „Use Arabic Presentation Form Unicodes“: beh-ar.init usw. bekommen den alten Präsentationsform-Code (FExx/FBxx), wenn sie keinen eigenen haben
function arabicPresentation(project, names) {
  const have = new Set(names || []); const gs = {}; for (const n in project.glyphSettings || {}) gs[n] = Object.assign({}, project.glyphSettings[n]);
  const used = new Set(Object.values(gs).flatMap((x) => String(x.unicode || '').split(/[ ,]+/).filter(Boolean).map((u) => u.toUpperCase())));
  const byBase = new Map(); for (const e of APF.split(' ')) { const m = /^([0-9A-F]+)([imf])([0-9A-F]+)$/.exec(e); if (m) byBase.set(m[3] + m[2], m[1]); }
  const cpOfName = (b) => { const own = gs[b] && String(gs[b].unicode || '').split(/[ ,]+/)[0]; if (own) return own.replace(/^U\+/i, '').toUpperCase(); const ch = charFromName(b); return ch ? ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') : null; };
  let n = 0;
  for (const g of have) { const m = /^(.+)\.(init|medi|fina)$/.exec(g); if (!m || (gs[g] && gs[g].unicode)) continue; const bc = cpOfName(m[1]); if (!bc) continue;
    const pf = byBase.get(bc + { init: 'i', medi: 'm', fina: 'f' }[m[2]]); if (!pf || used.has(pf)) continue; gs[g] = Object.assign(gs[g] || {}, { unicode: pf }); used.add(pf); n++; }
  return n ? gs : null;
}
export function prepParams(project, names) {
  let pj = project;
  const set = (o) => { pj = pj === project ? Object.assign({}, project) : pj; Object.assign(pj, o); };
  // DisableAllAutomaticBehaviour: keine automatischen Features, keine automatische Komponenten-Ausrichtung,
  // keine automatisch erzeugten Varianten-Komposita
  if (on(cp(project, 'DisableAllAutomaticBehaviour'))) set({ autoFeatures: false, autoAlign: false, autoComposites: false });
  // Color Layers to SVG: Farbebenen zusätzlich als SVG-Tabelle schreiben
  if (on(cp(project, 'Color Layers to SVG'))) set({ svgTable: true });
  if (on(cp(project, 'Use Arabic Presentation Form Unicodes'))) { const gs = arabicPresentation(project, names); if (gs) set({ glyphSettings: gs }); }
  return pj;
}
export function weightYOf(project, inst) {
  const own = ((inst && inst.customParams) || []).find((c) => c && c.name === 'InterpolationWeightY' && !c.disabled);
  const v = own ? own.value : cp(project, 'InterpolationWeightY');
  return v !== undefined && v !== '' && !isNaN(+v) ? +v : null;
}

// „Local Interpolation“ (Instanz oder Schrift): "120; include: a, g, s" bzw. je Achse ein Wert ("120; 80; include: …").
// Die genannten Glyphen werden an diesem Ort interpoliert: alle Master-Ebenen bekommen dafür die Form von dort.
export function localInterpolationRaws(project, inst, raws, warnings = []) {
  const own = ((inst && inst.customParams) || []).filter((c) => c && c.name === 'Local Interpolation' && !c.disabled).map((c) => c.value);
  const all = own.concat((project.customParams || []).filter((c) => c && c.name === 'Local Interpolation' && !c.disabled).map((c) => c.value));
  if (!all.length) return raws;
  const ms = (project.masters || []).map((m) => ({ ...m, loc: +m.loc })); if (ms.length < 2) return raws;
  const multi = (project.axes || []).length > 1; const map = new Map();
  for (const v of all) { const parts = String(v).split(';').map((x) => x.trim()).filter(Boolean); const k = parts.findIndex((x) => /^include\s*:/i.test(x)); if (k < 1) { warnings.push('Local Interpolation: “' + v + '” not understood (e.g. "120; include: a, g").'); continue; }
    const nums = parts.slice(0, k).map(Number); if (nums.some(isNaN)) { warnings.push('Local Interpolation: “' + v + '” needs numbers before include:.'); continue; }
    for (const g of parts[k].replace(/^include\s*:/i, '').split(/[\s,]+/).filter(Boolean)) if (!map.has(g)) map.set(g, multi ? nums : nums[0]); }
  if (!map.size) return raws;
  /* Seitenabstände pro Master (masterMetrics) gelten für diese Glyphen nicht: die Form vom lokalen Ort bringt ihre Abstände mit */
  const gs = Object.assign({}, project.glyphSettings || {}); for (const n of map.keys()) if (gs[n] && gs[n].masterMetrics) { gs[n] = Object.assign({}, gs[n]); delete gs[n].masterMetrics; } project.glyphSettings = gs;
  return raws.map((r) => { if (!map.has(r.name)) return r; const g = interpolateRaw(r, ms, map.get(r.name), warnings, true); const layers = {}; /* nur Master-Ebenen, alle mit der Form vom lokalen Ort (Zwischen-/Wechsel-Ebenen würden sonst mitmischen) */ for (const m of ms) if (r.layers[m.name]) layers[m.name] = Object.assign({}, r.layers[m.name], g, { masterPair: undefined }); return { ...r, layers }; });
}

// ---- nach dem Bauen ----
const u16 = (a, o, v) => { a[o] = (v >> 8) & 255; a[o + 1] = v & 255; };
const i16 = (a, o, v) => u16(a, o, v < 0 ? v + 65536 : v);
const g16 = (a, o) => (a[o] << 8) | a[o + 1];
const s16 = (a, o) => { const v = g16(a, o); return v > 32767 ? v - 65536 : v; };

export function wantsVertical(project) {
  const ev = cp(project, 'Export vmtx Table');
  if (ev !== undefined) return on(ev);
  return ['vheaVertAscender', 'vheaVertDescender', 'vheaVertLineGap'].some((n) => mp(project, n) !== undefined);
}

export function postParams(bytes, project, opts = {}) {
  const vert = wantsVertical(project), webOnly = on(cp(project, 'Webfont Only'));
  if (!vert && !webOnly) return bytes;
  const { flavor, tables } = readTables(bytes); let touched = false;
  if (vert && tables.hhea && tables.hmtx) {
    const f = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const upm = f.unitsPerEm || 1000; const hh = tables.hhea;
    const asc = mp(project, 'vheaVertAscender'), dsc = mp(project, 'vheaVertDescender'), gap = mp(project, 'vheaVertLineGap');
    // wie Glyphs: ohne Angaben ein Geviert, die Mitte auf halber Höhe zwischen Ober- und Unterlänge
    const A = asc !== undefined ? Math.round(+asc) : Math.round(upm / 2), D = dsc !== undefined ? Math.round(+dsc) : -Math.round(upm / 2), G = gap !== undefined ? Math.round(+gap) : 0;
    const hAsc = s16(hh, 4), hDsc = s16(hh, 6); const top = Math.round((hAsc + hDsc) / 2 + upm / 2); /* Oberkante der vertikalen Zeile */
    const adv = A - D; const N = f.numGlyphs; const vm = new Uint8Array(4 * N);
    let minT = 32767, minB = 32767, maxExt = -32768;
    for (let i = 0; i < N; i++) {
      const g = f.glyphs.get(i); let tsb = 0;
      const bb = g.path && g.path.commands && g.path.commands.length ? g.getBoundingBox() : null;
      if (bb && isFinite(bb.y2)) { tsb = Math.round(top - bb.y2); const bsb = adv - tsb - Math.round(bb.y2 - bb.y1); minT = Math.min(minT, tsb); minB = Math.min(minB, bsb); maxExt = Math.max(maxExt, tsb + Math.round(bb.y2 - bb.y1)); }
      u16(vm, 4 * i, adv); i16(vm, 4 * i + 2, tsb);
    }
    const vh = new Uint8Array(36); u16(vh, 0, 1); u16(vh, 2, 0x1000); // Version 1.1
    i16(vh, 4, A); i16(vh, 6, D); i16(vh, 8, G); u16(vh, 10, adv); i16(vh, 12, minT === 32767 ? 0 : minT); i16(vh, 14, minB === 32767 ? 0 : minB); i16(vh, 16, maxExt === -32768 ? 0 : maxExt);
    i16(vh, 18, 0); i16(vh, 20, 1); i16(vh, 22, 0); /* caretSlopeRise 0, Run 1: senkrechter Text */ u16(vh, 34, N);
    tables.vhea = vh; tables.vmtx = vm; touched = true;
  } else if (!vert && cp(project, 'Export vmtx Table') !== undefined && (tables.vhea || tables.vmtx)) { delete tables.vhea; delete tables.vmtx; touched = true; }
  if (webOnly) {
    // Nur Webfont: keine Glyphennamen, keine Mac-Namen, keine Familien-Gruppierung für Desktop-Menüs
    if (tables.post && tables.post.length >= 32) { const p = tables.post.slice(0, 32); u16(p, 0, 3); u16(p, 2, 0); tables.post = p; }
    if (tables.name && g16(tables.name, 0) === 0) { tables.name = filterName(tables.name, (r) => r.platform !== 1 && ![16, 17, 21, 22].includes(r.id)); }
    touched = true;
  }
  return touched ? writeTables(flavor, tables) : bytes;
}

// name-Tabelle (Format 0) mit Filter neu schreiben
function filterName(t, keep) {
  const n = g16(t, 2), so = g16(t, 4); const recs = [];
  for (let i = 0; i < n; i++) { const o = 6 + 12 * i; const r = { platform: g16(t, o), enc: g16(t, o + 2), lang: g16(t, o + 4), id: g16(t, o + 6) }; const len = g16(t, o + 8), off = g16(t, o + 10); r.data = t.slice(so + off, so + off + len); if (keep(r)) recs.push(r); }
  const head = 6 + 12 * recs.length; const size = head + recs.reduce((s, r) => s + r.data.length, 0); const out = new Uint8Array(size);
  u16(out, 0, 0); u16(out, 2, recs.length); u16(out, 4, head); let off = 0;
  recs.forEach((r, i) => { const o = 6 + 12 * i; u16(out, o, r.platform); u16(out, o + 2, r.enc); u16(out, o + 4, r.lang); u16(out, o + 6, r.id); u16(out, o + 8, r.data.length); u16(out, o + 10, off); out.set(r.data, head + off); off += r.data.length; });
  return out;
}

export const MORE_PARAMS = ['DisableAllAutomaticBehaviour', 'Color Layers to SVG', 'InterpolationWeightY', 'Export vmtx Table', 'vheaVertAscender', 'vheaVertDescender', 'vheaVertLineGap', 'Webfont Only', 'Ignore Vertical Hints', 'Use Arabic Presentation Form Unicodes', 'Keep Kerning in one Lookup', 'Use Extension Kerning', 'Local Interpolation'];
