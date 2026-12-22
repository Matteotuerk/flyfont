// Ductus – Custom Parameter „Hangul Composition Groups“ (Handbuch): Gruppen gleich aufgebauter Hangeul-Glyphen;
// die erste Glyphe einer Gruppe ist die Schlüsselglyphe (Key). Wert: Liste, je Eintrag eine Gruppe als
// Namen (durch Leerzeichen/Komma getrennt) oder als Liste von Namen.
const cpOf = (project, n) => ((project && project.customParams) || []).find((x) => x && x.name === n && !x.disabled);
export function hangulGroups(project) {
  const c = cpOf(project, 'Hangul Composition Groups'); if (!c) return null; let v = c.value;
  if (typeof v === 'string') v = v.split(/[;\n]+/);
  if (!Array.isArray(v)) return null;
  const gs = v.map((e) => (Array.isArray(e) ? e.map(String) : String(e).split(/[\s,]+/)).map((s) => s.trim()).filter(Boolean)).filter((g) => g.length);
  return gs.length ? gs : null;
}
// Schlüsselglyphe zu einer Glyphe (oder null); isHangulKey: Glyphe ist erste einer Gruppe
export function hangulKeyOf(project, name) { const gs = hangulGroups(project); if (!gs) return null; for (const g of gs) if (g.includes(name)) return g[0]; return null; }
export function isHangulKey(project, name) { const gs = hangulGroups(project); return gs ? gs.some((g) => g[0] === name) : null; }
