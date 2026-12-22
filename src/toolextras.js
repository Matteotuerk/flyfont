// Ductus – kleine Werkzeug-Details aus dem Handbuch: Kontextmenü der Primitives (Draw Circle / Draw Rectangle)
import { app, hooks, saveSettings, changed } from './app.js';
import { setTool } from './main.js';

export function registerToolExtras() {
  /* zuletzt anhängen, damit die Glyphs-Reihenfolge (ctxmenu.js) die beiden Einträge oben lässt */
  setTimeout(() => hooks.ctx.push((d, ids) => {
    if (d.where !== 'edit' || app.tool !== 'shape' || !Array.isArray(ids)) return ids;
    const pick = (k) => () => { app.settings.shapeKind = k; saveSettings(); setTool('shape'); changed('view'); };
    return [{ label: 'Draw Circle', checked: app.settings.shapeKind === 'oval', run: pick('oval') }, { label: 'Draw Rectangle', checked: app.settings.shapeKind !== 'oval', run: pick('rect') }, '-', ...ids];
  }), 5);
}
