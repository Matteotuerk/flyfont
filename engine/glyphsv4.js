// Glyphs-4-Dateien (.formatVersion = 4) auf das Version-3-Modell abbilden, das der Rest des Imports versteht.
// Grundlage: öffentliche Spezifikation „GlyphsFileFormatv4.md“ (GlyphsSDK, Stand 18.11.2026).
import { normalizeNodes } from './curvetypes.js';

const prop = (props, keys) => {
  for (const key of keys) {
    const q = (props || []).find((x) => x && x.key === key); if (!q) continue;
    if (q.value !== undefined) return String(q.value);
    const v = (q.values || []).find((x) => x.language === 'dflt') || (q.values || [])[0]; if (v) return String(v.value);
  }
  return '';
};
const truthy = (v) => v === 1 || v === true || v === '1';
const off = (v) => v === 0 || v === false || v === '0';

export function upgradeV4(d, warnings) {
  const info = {};
  convertColors(d, 4, 3);
  // Familienname steht in Version 4 nur noch in den Eigenschaften
  if (!d.familyName) { const f = prop(d.properties, ['familyNames', 'familyName']); if (f) d.familyName = f; }
  // Farbpaletten: neue Struktur → Liste von Farblisten wie in Version 3
  for (const c of d.customParameters || []) {
    if (c && c.name === 'Color Palettes' && c.value && !Array.isArray(c.value) && Array.isArray(c.value.palettes)) c.value = c.value.palettes.map((p) => p.colors || []);
  }
  if (d.palettes && Array.isArray(d.palettes.palettes) && !(d.customParameters || []).some((c) => c && c.name === 'Color Palettes')) (d.customParameters = d.customParameters || []).push({ name: 'Color Palettes', value: d.palettes.palettes.map((p) => p.colors || []) });
  // Kursiv-Steigung („italic slope“: pos = Lauf, over = Anstieg) → Kursivwinkel
  (d.metrics || []).forEach((m, i) => {
    if (!m || (m.type || m.name) !== 'italic slope') return;
    m.type = 'italic angle';
    for (const fm of d.fontMaster || []) { const v = (fm.metricValues || [])[i]; if (v && (+v.over || +v.pos)) fm.metricValues[i] = { pos: (Math.atan2(+v.pos || 0, +v.over || 1) * 180) / Math.PI }; }
  });
  if ((d.fontMaster || []).some((m) => off(m.active))) warnings.push('Glyphs 4: ausgeschaltete Master werden wie normale Master gelesen.');
  // Instanzen: Name steht in den Eigenschaften; Partikel-Einstellungen sind keine einzelnen Schnitte
  const parts = (d.instances || []).filter((it) => it.type === 'particles');
  if (parts.length) warnings.push('Glyphs 4: ' + parts.length + ' Partikel-Einstellung(en) übersprungen (Aufbau nicht öffentlich beschrieben). Lege die Partikel im Schrift-Tab neu an und erzeuge die Schnitte.');
  d.instances = (d.instances || []).filter((it) => it.type !== 'particles').map((it) => (it.name ? it : { ...it, name: prop(it.properties, ['styleNames', 'name', 'styleName']) || 'Regular' }));
  if (d.kerningContext && Object.keys(d.kerningContext).length) warnings.push('Glyphs 4: Kontext-Kerning wird nicht übernommen.');
  const nFont = (d.axes || []).length || 1;
  // Glyphen
  for (const g of d.glyphs || []) {
    g.layers = (g.layers || []).filter((L) => !off(L.active));
    for (const L of g.layers) {
      for (const key of ['shapes', 'background']) {
        const holder = key === 'shapes' ? L : L.background; if (!holder || !holder.shapes) continue;
        // Formgruppen: Eigenschaften (ausgeblendet) erben, Gruppen selbst entfernen
        const groups = {}; for (const sh of holder.shapes) if (sh && sh.groupId !== undefined && !sh.nodes && !sh.ref) groups[sh.groupId] = sh.attr || {};
        const hiddenG = (id, depth = 0) => { const a = groups[id]; if (!a || depth > 20) return false; return truthy(a.hidden) || (a.group !== undefined && hiddenG(a.group, depth + 1)); };
        holder.shapes = holder.shapes.filter((sh) => {
          if (!sh || (sh.groupId !== undefined && !sh.nodes && !sh.ref)) return false;
          const a = sh.attr || {}; if (truthy(a.hidden) || (a.group !== undefined && hiddenG(a.group))) return false;
          return true;
        });
        for (const sh of holder.shapes) if (sh.nodes) sh.nodes = normalizeNodes(sh.nodes, !off(sh.closed), info);
      }
    }
    // Smart Glyph in Version 4: Achsen am Glyph, Pol-Ebenen über attr.coordinates (Font-Achsen + Glyph-Achsen)
    if (Array.isArray(g.axes) && g.axes.length && !(g.partsSettings && g.partsSettings.length)) {
      const nG = g.axes.length; const vals = g.axes.map((a) => [+a.default || 0]);
      const coordsOf = (L) => { const c = L.attr && L.attr.coordinates; if (!Array.isArray(c)) return null; if (c.length === nFont + nG) return c.slice(nFont); if (c.length === nG) return c; return null; };
      for (const L of g.layers) { const c = coordsOf(L); if (c) c.forEach((v, i) => { if (v !== '-' && isFinite(+v)) vals[i].push(+v); }); }
      g.partsSettings = g.axes.map((a, i) => ({ name: a.name || a.tag || 'Achse' + (i + 1), bottomValue: Math.min(...vals[i]), topValue: Math.max(...vals[i]) }));
      for (const L of g.layers) {
        const c = coordsOf(L); if (!c || !L.associatedMasterId) continue;
        const sel = {}; c.forEach((v, i) => { const ps = g.partsSettings[i]; const x = v === '-' ? +g.axes[i].default || 0 : +v; sel[ps.name] = Math.abs(x - ps.topValue) < Math.abs(x - ps.bottomValue) ? 2 : 1; });
        L.partSelection = sel; delete L.attr.coordinates;
      }
      // Master-Ebenen liegen auf den Standardwerten der Glyph-Achsen
      for (const L of g.layers) if ((!L.associatedMasterId || L.associatedMasterId === L.layerId) && !L.partSelection) { const sel = {}; g.axes.forEach((a, i) => { const ps = g.partsSettings[i], x = +a.default || 0; sel[ps.name] = Math.abs(x - ps.topValue) < Math.abs(x - ps.bottomValue) ? 2 : 1; }); L.partSelection = sel; }
    }
  }
  if (info.spiro) warnings.push('Glyphs 4: ' + info.spiro + ' Pfad(e) mit Spiro-Kurven („Raph New Spiral“) wurden wie Hobby-Kurven berechnet; Form leicht abweichend möglich.');
  d['.formatVersion'] = 3;
  return d;
}

/* Farben, Strichlage, Verläufe und Anker-Benutzerdaten zwischen Version 3 und 4 umrechnen (Spezifikation: Farbanteile in Version 4 0…1,
   strokePos in Version 4 −1 innen … 0 Mitte … 1 außen, in Version 3 0 außen … 0,5 Mitte … 1 innen; radialer Verlauf „radial“ statt „circle“) */
const COLOR_KEYS = ['fillColor', 'strokeColor'];
function convColor(c, up) {
  if (!Array.isArray(c) || !c.length || c[0] === 'p' || typeof c[0] !== 'number' && isNaN(+c[0])) return c;
  return c.map((v) => { const n = +v; if (!isFinite(n)) return v; const r = up ? n / 255 : n * 255; return Math.round(r * 10000) / 10000; });
}
function convAttr(a, up) {
  if (!a || typeof a !== 'object') return;
  for (const k of COLOR_KEYS) if (a[k] !== undefined) a[k] = convColor(a[k], up);
  if (Array.isArray(a.color)) a.color = convColor(a.color, up);
  if (a.strokePos !== undefined && isFinite(+a.strokePos)) { const v = +a.strokePos; a.strokePos = up ? Math.round((1 - 2 * v) * 10000) / 10000 : Math.round(((1 - v) / 2) * 10000) / 10000; }
  for (const gk of ['gradient', 'strokeGradient']) { const g = a[gk]; if (!g || typeof g !== 'object') continue;
    if (Array.isArray(g.colors)) g.colors = g.colors.map((st) => (Array.isArray(st) ? [convColor(st[0], up), ...st.slice(1)] : st));
    if (up && g.type === 'circle') g.type = 'radial'; else if (!up && g.type === 'radial') g.type = 'circle'; }
  for (const sk of ['shadow', 'shadowIn']) if (a[sk] && a[sk].color) a[sk].color = convColor(a[sk].color, up);
}
export function convertColors(d, from, to) {
  const up = from < 4 && to >= 4, down = from >= 4 && to < 4; if (!up && !down) return;
  for (const c of d.customParameters || []) if (c && c.name === 'Color Palettes') {
    if (up && Array.isArray(c.value)) c.value = { palettes: c.value.map((cols) => ({ colors: (cols || []).map((x) => convColor(x, true)) })) };
    else if (!up && c.value && Array.isArray(c.value.palettes)) c.value.palettes.forEach((p) => { p.colors = (p.colors || []).map((x) => convColor(x, false)); });
  }
  if (!up && d.palettes && Array.isArray(d.palettes.palettes)) d.palettes.palettes.forEach((p) => { p.colors = (p.colors || []).map((x) => convColor(x, false)); });
  for (const g of d.glyphs || []) {
    if (Array.isArray(g.color)) g.color = convColor(g.color, up);
    for (const L of g.layers || []) {
      if (Array.isArray(L.color)) L.color = convColor(L.color, up);
      for (const holder of [L, L.background]) { if (!holder) continue;
        for (const sh of holder.shapes || []) { convAttr(sh.attr, up); if (Array.isArray(sh.color)) sh.color = convColor(sh.color, up); }
        for (const a of holder.anchors || []) { if (up && a.userData) { a.attr = { ...(a.attr || {}), userData: a.userData }; delete a.userData; } else if (!up && a.attr && a.attr.userData) { a.userData = a.attr.userData; delete a.attr.userData; if (!Object.keys(a.attr).length) delete a.attr; } }
      }
    }
  }
}
/* Version-3-Dokument als Version 4 schreiben (File Format Version „Version 4“) */
export function exportV4(d) {
  convertColors(d, 3, 4);
  const setProp = (o, key, val) => { if (!val) return; const P = (o.properties = o.properties || []); if (P.some((x) => x && x.key === key)) return; P.unshift({ key, values: [{ language: 'dflt', value: String(val) }] }); };
  if (d.familyName != null) { setProp(d, 'familyNames', d.familyName); delete d.familyName; }
  for (const it of d.instances || []) { if (it.name != null) { setProp(it, 'styleNames', it.name); delete it.name; } }
  const o = {}; for (const k of Object.keys(d)) { o[k] = d[k]; } o['.formatVersion'] = 4; if (o['.appVersion'] == null || +o['.appVersion'] < 4000) o['.appVersion'] = '4000';
  /* Reihenfolge: .appVersion, .formatVersion vorne */
  const out = { '.appVersion': o['.appVersion'], '.formatVersion': 4 }; for (const k of Object.keys(o)) if (!(k in out)) out[k] = o[k]; return out;
}
