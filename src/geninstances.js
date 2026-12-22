// Ductus – File › Generate Instances (Handbuch E74, eigene Umsetzung nach der Beschreibung):
// jede gewählte Instanz wird zu einer eigenen .glyphs-Datei mit genau einem Master an ihrem Ort –
// Umrisse, Breiten, Anker und Komponenten interpoliert, Metriken und Kerning gewichtet gemischt.
import { app, cmdById, toast } from './app.js';
import { dialog } from './main.js';
import { loadFontFromText, download, openText } from './io.js';
import { buildGlyphsText } from './glyphsio.js';
import { interpolateGlyph, masterLocs } from './layers.js';
import { sourceWeights } from '../engine/varmodel.js';
import { clone } from './model.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const METRIC_KEYS = ['ascender', 'capHeight', 'xHeight', 'descender', 'italicAngle'];

// wie Glyphs beim Erzeugen: auf ganze Einheiten runden
function roundLayer(L) { const R = (v) => Math.round(+v || 0); if (L.width != null) L.width = R(L.width);
  for (const P of L.paths || []) for (const q of P.pts) for (const k of ['a', 'l', 'r']) if (q[k]) q[k] = [R(q[k][0]), R(q[k][1])];
  for (const a of L.anchors || []) { a.x = R(a.x); a.y = R(a.y); } for (const c of L.components || []) { if (c.x != null) c.x = R(c.x); if (c.y != null) c.y = R(c.y); } }
// neue Schrift (Font) für Instanz k
export function instanceFont(k) {
  const src = app.font, p = src.project, x = (p.instances || [])[k]; if (!x) return null;
  const locs = masterLocs(x); const mLocs = p.masters.map(masterLocs);
  const w = p.masters.length > 1 ? sourceWeights(mLocs, locs, 0) : [1];
  const mix = (vals) => { let s = 0, any = false; vals.forEach((v, i) => { if (v != null && v !== '' && !isNaN(+v)) { s += w[i] * +v; any = true; } }); return any ? Math.round(s * 100) / 100 : undefined; };
  const F = loadFontFromText(buildGlyphsText(src), 'instance.glyphs'); const P = F.project;
  const mName = x.name || 'Regular';
  const m = clone(p.masters[0]); for (const key of Object.keys(m)) if (!['name', 'loc', 'locs'].includes(key) && !METRIC_KEYS.includes(key) && key !== 'zones') delete m[key];
  m.name = mName; m.loc = locs[0]; if (locs.length > 1) m.locs = locs.slice(); else delete m.locs;
  for (const key of METRIC_KEYS) { const v = mix(p.masters.map((q) => q[key] ?? p[key])); if (v !== undefined) m[key] = v; }
  P.masters = [m];
  let bad = 0;
  for (const g of F.glyphs) {
    const r = interpolateGlyph(g.name, locs);
    let L = r && r.layer ? clone(r.layer) : clone(src.glyph(g.name).layers[p.masters[0].name] || { width: 600, paths: [], components: [], anchors: [] });
    if (r && r.incompatible) bad++;
    delete L.meta; delete L.assoc; roundLayer(L); g.layers = { [mName]: L };
  }
  for (const e of P.kerning || []) { if (!e.mv) continue; const v = mix(p.masters.map((q) => e.mv[q.name] ?? e.value ?? 0)); e.mv = { [mName]: Math.round(v || 0) }; e.value = Math.round(v || 0); }
  if (x.familyName) P.familyName = x.familyName;
  const it = clone(x); delete it.locs; it.loc = locs[0]; if (locs.length > 1) it.locs = locs.slice(); P.instances = [it];
  P.customParams = (P.customParams || []).filter((c) => c && !['Virtual Master', 'Axis Mappings', 'Variable Font Origin', 'Disable Masters'].includes(c.name));
  delete P.axisMappings; delete P.variableOrigin;
  F.reindex && F.reindex();
  return { font: F, file: ((P.familyName || 'Font') + '-' + mName).replace(/[\\/:*?"<>|\s]+/g, '') + '.glyphs', incompatible: bad };
}

export async function generateInstances() {
  if (!app.font) return; const I = app.font.project.instances || [];
  if (!I.length || app.font.project.masters.length < 2) { toast('Generate Instances needs at least two masters and one export in File › Font Info › Exports.', 'warn', 4500); return; }
  const body = '<p class="dlgHint">Each checked export becomes a new Glyphs document with a single master at its position (outlines, metrics and kerning interpolated). The documents open in Ductus; switch between them in the Window menu. Use it to fine-tune a static style by hand.</p>' +
    I.map((x, k) => '<label class="chk"><input type="checkbox" data-gi="' + k + '"' + (x.exports !== false ? ' checked' : '') + '> ' + esc(x.name || 'Instance ' + (k + 1)) + '</label>').join('');
  const r = await dialog('Generate Instances', body, [{ label: 'Cancel', value: null }, { label: 'Generate', primary: true, value: 'ok' }]);
  if (r !== 'ok') return;
  const ks = I.map((_, k) => k).filter((k) => { const el = document.querySelector('#dlgBody [data-gi="' + k + '"]'); return el && el.checked; });
  let n = 0, bad = 0;
  /* Handbuch: Generate Instances legt je Instanz eine neue Glyphs-Datei an – sie öffnen sich wie in Glyphs als neue Dokumente (Window-Menü), ungespeichert */
  const made = [];
  for (const k of ks) { try { const res = instanceFont(k); if (!res) continue; made.push([res.file, buildGlyphsText(res.font)]); n++; bad += res.incompatible; } catch (e) { console.error(e); toast('Could not generate “' + (I[k].name || '') + '”: ' + e.message, 'err'); } }
  for (const [file, text] of made) { openText(text, file); app.savedRev = -1; }
  if (n) toast(n + ' new document(s) opened (Window menu)' + (bad ? '; ' + bad + ' glyph(s) were not compatible and copy the nearest master' : '') + '. Save them with File › Save.', 'ok', 5000);
}

export function initGenerateInstances() {
  const c = cmdById.get('generateInstances'); if (c) { c.run = () => generateInstances(); c.enabled = () => !!app.font; delete c.todo; delete c.disabledMsg; c.syn = 'generate instances static glyphs file per instance interpolate'; }
  window.__ffGI = { instanceFont, generateInstances }; window.__ffGIText = (F) => buildGlyphsText(F);
}
