// Flyfont – Path › Assign Background… und Path › Interpolate with Background (wie Glyphs)
import { app, changed, activeGlyphName, activeLayer, snapshotLayer, recordLayer, editLayer, editFont, toast, cmd, cmdById, curTab } from './app.js';
import { clone } from './model.js';
import { dialog } from './main.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isFontTab = () => { const t = curTab(); return t && t.type === 'font'; };
const targets = () => (isFontTab() ? [...app.fontSel] : [activeGlyphName()].filter(Boolean));
// Vorschlag: gleiche Glyphe ohne letzte Endung (a.ss01 → a), sonst nichts
const baseName = (n) => { const i = n.lastIndexOf('.'); return i > 0 && app.font.glyph(n.slice(0, i)) ? n.slice(0, i) : ''; };
const flatCopy = (name, m) => clone(app.font.flatPaths(name, m)).map((P) => ({ closed: P.closed !== false, pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, smooth: !!q.smooth })) }));

export async function assignBackground() {
  const names = targets(); if (!names.length) { toast('Select a glyph first.', 'info'); return; }
  const one = names.length === 1; const sug = one ? baseName(names[0]) : '';
  const body = '<p class="dlgHint">' + (one ? 'The outlines of this glyph go into the background of “' + esc(names[0]) + '”.' : 'Each of the ' + names.length + ' glyphs gets the glyph without its last suffix (a.ss01 → a) as background, or the glyph you type here.') + '</p>' +
    '<label class="dlgRow"><span>Glyph</span><input id="abName" value="' + esc(sug) + '" placeholder="' + (one ? 'e.g. n' : 'empty = without suffix') + '" spellcheck="false" list="abList"></label>' +
    '<datalist id="abList">' + app.font.glyphs.slice(0, 3000).map((g) => '<option value="' + esc(g.name) + '">').join('') + '</datalist>' +
    '<label class="chk"><input type="checkbox" id="abAll"' + (app.settings.assignBgAll ? ' checked' : '') + '> All masters</label>' +
    '<label class="chk"><input type="checkbox" id="abKeep"' + (app.settings.assignBgKeep ? ' checked' : '') + '> Keep the current background (add to it)</label>';
  const r = await dialog('Assign Background', body, [{ label: 'Cancel' }, { label: 'Assign', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const typed = document.getElementById('abName').value.trim(); const all = document.getElementById('abAll').checked, keep = document.getElementById('abKeep').checked;
  app.settings.assignBgAll = all; app.settings.assignBgKeep = keep;
  if (typed && !app.font.glyph(typed)) { toast('There is no glyph “' + typed + '”.', 'warn'); return; }
  const pairs = names.map((n) => [n, typed || baseName(n)]).filter(([n, s]) => s && s !== n);
  if (!pairs.length) { toast(one ? 'Type the name of the glyph for the background.' : 'None of the selected glyphs has a suffix to strip. Type a glyph name.', 'warn'); return; }
  const ms = all ? app.font.masters : [app.master]; let n = 0;
  const put = (L, src, m) => { const bg = L.background && keep ? L.background : { paths: [], components: [], anchors: [] }; bg.paths = (keep ? bg.paths : []).concat(flatCopy(src, m)); L.background = bg; n++; };
  if (pairs.length === 1 && !all && !isFontTab()) editLayer('Assign Background', (L) => put(L, pairs[0][1], app.master));
  else editFont('Assign Background', (f) => { for (const [nm, src] of pairs) for (const m of ms) { const g = f.glyph(nm); if (g && g.layers[m]) put(g.layers[m], src, m); } });
  app.settings.showBackground = true;
  toast('Background assigned in ' + n + ' layer(s)' + (one ? ' from “' + pairs[0][1] + '”' : '') + '.', 'ok');
}

// Pfade mit dem Hintergrund mischen; nur bei gleicher Struktur (Pfade und Punkte)
function bgCompatible(L) {
  const bg = L && L.background; if (!bg || !bg.paths.length) return 'This layer has no background (Path › Assign Background… or Ctrl+B).';
  if (bg.paths.length !== L.paths.length) return 'Not compatible: the layer has ' + L.paths.length + ' path(s), the background ' + bg.paths.length + '.';
  for (let i = 0; i < L.paths.length; i++) if (L.paths[i].pts.length !== bg.paths[i].pts.length) return 'Not compatible: path ' + (i + 1) + ' has ' + L.paths[i].pts.length + ' points, in the background ' + bg.paths[i].pts.length + '.';
  return '';
}
function mix(orig, bg, t) {
  const lerp = (a, b) => [Math.round((a[0] + (b[0] - a[0]) * t) * 100) / 100, Math.round((a[1] + (b[1] - a[1]) * t) * 100) / 100];
  return orig.map((P, i) => ({ ...P, pts: P.pts.map((q, k) => { const w = bg[i].pts[k]; return { ...q, a: lerp(q.a, w.a), l: lerp(q.l, w.l), r: lerp(q.r, w.r) }; }) }));
}
export async function interpolateWithBackground() {
  const L = activeLayer(); const name = activeGlyphName(); if (!L || !name) return;
  const err = bgCompatible(L); if (err) { toast(err, 'warn', 4500); return; }
  const before = snapshotLayer(name, app.master); const orig = clone(L.paths), bg = clone(L.background.paths);
  const t0 = app.settings.interpolateBg ?? 50;
  const body = '<p class="dlgHint">0 % = the outline as it is, 100 % = the background.</p><div class="dlgRow"><input type="range" id="ibgR" min="-50" max="150" value="' + t0 + '" style="flex:1"><input id="ibgN" value="' + t0 + '" style="width:56px"> %</div>';
  const show = (v) => { const al = activeLayer(); if (!al) return; al.paths = mix(orig, bg, v / 100); app.font.touch(); changed('layer'); };
  show(t0);
  const r = await dialog('Interpolate with Background', body, [{ label: 'Cancel' }, { label: 'Apply', primary: true, value: 'ok' }], { onInput: (e) => {
    const v = parseFloat(String(e.target.value).replace(',', '.')); if (isNaN(v)) return;
    if (e.target.id === 'ibgR') document.getElementById('ibgN').value = v; else document.getElementById('ibgR').value = v; show(v); } });
  const v = parseFloat(String((document.getElementById('ibgN') || {}).value || t0).replace(',', '.'));
  if (r !== 'ok' || isNaN(v)) { const al = activeLayer(); if (al) al.paths = orig; app.font.touch(); changed('layer'); return; }
  app.settings.interpolateBg = v; show(v); recordLayer('Interpolate with Background', name, app.master, before);
  toast('Interpolated ' + v + ' % towards the background.', 'ok');
}

export function initBgOps() {
  for (const [id, run, en] of [['assignBg', assignBackground, () => targets().length > 0], ['interpolateBg', interpolateWithBackground, () => !isFontTab() && !!activeLayer()]]) {
    const c = cmdById.get(id); if (c) { c.run = run; c.enabled = en; delete c.todo; delete c.disabledMsg; }
    else cmd(id, 'Path', id === 'assignBg' ? 'Assign Background…' : 'Interpolate with Background', '', run, { enabled: en });
  }
}
