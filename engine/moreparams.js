// Ductus – weitere Custom Parameters mit Export-Wirkung (Handbuch-Abgleich G2)
// prepParams: vor dem Bauen am Projekt; postParams: danach an den fertigen Tabellen.
import { readTables, writeTables } from './fontbuilder.js';
import * as opentype from 'opentype.js';

const on = (v) => v !== undefined && v !== null && v !== false && v !== 0 && v !== '0' && String(v).toLowerCase() !== 'false';
function cp(project, name) { const x = (project.customParams || []).find((c) => c && c.name === name && !c.disabled); return x ? x.value : undefined; }
// Master-Parameter (z. B. vhea-Werte) – erster Master, der ihn hat, sonst Schrift
function mp(project, name) {
  for (const m of project.masters || []) { const l = m.customParams || (project.masterParams || {})[m.name] || []; const x = l.find((c) => c && c.name === name && !c.disabled); if (x) return x.value; }
  return cp(project, name);
}

export function prepParams(project) {
  let pj = project;
  const set = (o) => { pj = pj === project ? Object.assign({}, project) : pj; Object.assign(pj, o); };
  // DisableAllAutomaticBehaviour: keine automatischen Features, keine automatische Komponenten-Ausrichtung,
  // keine automatisch erzeugten Varianten-Komposita
  if (on(cp(project, 'DisableAllAutomaticBehaviour'))) set({ autoFeatures: false, autoAlign: false, autoComposites: false });
  // Color Layers to SVG: Farbebenen zusätzlich als SVG-Tabelle schreiben
  if (on(cp(project, 'Color Layers to SVG'))) set({ svgTable: true });
  // InterpolationWeightY: eigener Ort für die y-Koordinaten der Instanz (erste Achse)
  return pj;
}
export function weightYOf(project, inst) {
  const own = ((inst && inst.customParams) || []).find((c) => c && c.name === 'InterpolationWeightY' && !c.disabled);
  const v = own ? own.value : cp(project, 'InterpolationWeightY');
  return v !== undefined && v !== '' && !isNaN(+v) ? +v : null;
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

export const MORE_PARAMS = ['DisableAllAutomaticBehaviour', 'Color Layers to SVG', 'InterpolationWeightY', 'Export vmtx Table', 'vheaVertAscender', 'vheaVertDescender', 'vheaVertLineGap', 'Webfont Only', 'Ignore Vertical Hints'];
