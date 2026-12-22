// Ductus – kleine Werkzeug-Details aus dem Handbuch: Kontextmenü der Primitives (Draw Circle / Draw Rectangle)
import { app, hooks, saveSettings, changed } from './app.js';
import { setTool, dialog } from './main.js';
import { cmd, isDirty, runCmd } from './app.js';
import { tauri } from './winapp.js';

export function registerToolExtras() {
  /* Glyphs-Fensterbefehle auf Windows (nur in der App; im Browser regelt das der Browser) */
  const inApp = () => !!tauri(); const tip = { disabledMsg: 'Only in the Ductus app for Windows.' };
  cmd('minimize', 'Window', 'Minimize', 'Ctrl+M', () => tauri()('window_minimize'), { enabled: inApp, ...tip, syn: 'window hide taskbar' });
  cmd('zoomWindow', 'Window', 'Zoom', '', () => tauri()('window_toggle_maximize'), { enabled: inApp, ...tip, syn: 'window maximize restore' });
  cmd('quit', 'File', 'Exit', 'Ctrl+Q', async () => { if (isDirty()) { const r = await dialog('Exit', '<p>The font has unsaved changes.</p>', [{ label: 'Cancel' }, { label: 'Save', value: 'save' }, { label: 'Don’t Save', value: 'quit' }]); if (r === 'save') { await runCmd('save'); if (isDirty()) return; } else if (r !== 'quit') return; } tauri()('app_quit'); }, { enabled: inApp, ...tip, syn: 'quit close app' });
  /* zuletzt anhängen, damit die Glyphs-Reihenfolge (ctxmenu.js) die beiden Einträge oben lässt */
  setTimeout(() => hooks.ctx.push((d, ids) => {
    if (d.where !== 'edit' || app.tool !== 'shape' || !Array.isArray(ids)) return ids;
    const pick = (k) => () => { app.settings.shapeKind = k; saveSettings(); setTool('shape'); changed('view'); };
    return [{ label: 'Draw Circle', checked: app.settings.shapeKind === 'oval', run: pick('oval') }, { label: 'Draw Rectangle', checked: app.settings.shapeKind !== 'oval', run: pick('rect') }, '-', ...ids];
  }), 5);
}
