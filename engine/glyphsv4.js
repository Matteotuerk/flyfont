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
