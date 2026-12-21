// Ductus – File › Generate Instances: jede Instanz als eigene .glyphs-Datei mit einem Master (interpoliert).
// Mehrere Instanzen kommen in einer .zip; Umrisse, Komponenten, Anker, Breiten, Metriken und Kerning werden an der Stelle der Instanz berechnet.
import { app, toast, cmd } from './app.js';
import { dialog } from './main.js';
import { Font, clone } from './model.js';
import { buildGlyphsText } from './glyphsio.js';
import { download } from './io.js';
import { zipStore } from './ufoexport.js';
import { interpolateGlyph, masterLocs } from './layers.js';
import { sourceWeights } from '../engine/varmodel.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NUM_KEYS = ['ascender', 'capHeight', 'xHeight', 'descender', 'italicAngle', 'stemV', 'stemH', 'overshoot', 'typoAscender', 'typoDescender', 'typoLineGap', 'hheaAscender', 'hheaDescender', 'hheaLineGap', 'winAscent', 'winDescent', 'underlinePosition', 'underlineThickness'];

// Font-Modell für eine Instanz (ohne die Datei zu ändern)
export function instanceFont(font, inst) {
  const p = font.project; const ms = p.masters || []; const locs = masterLocs(inst); const mLocs = ms.map(masterLocs);
  const w = ms.length > 1 ? sourceWeights(mLocs, locs, 0) : [1];
  const blend = (vals) => (vals.every((v) => v === undefined || v === '') ? undefined : Math.round(vals.reduce((a, v, i) => a + (w[i] ? (+v || 0) * w[i] : 0), 0) * 100) / 100);
  const nearest = mLocs.reduce((b, l, i) => { const d = l.reduce((a, v, j) => a + Math.abs(v - locs[j]), 0); return d < b[1] ? [i, d] : b; }, [0, Infinity])[0];
  const name = inst.name || 'Regular';
  const pj = clone(p);
  const m = clone(ms[nearest] || { name }); m.name = name; m.loc = locs[0]; if (locs.length > 1) m.locs = locs.slice(); else delete m.locs; delete m.id;
  for (const k of NUM_KEYS) { const v = blend(ms.map((q) => (q[k] === undefined || q[k] === '' ? p[k] : q[k]))); if (v !== undefined) m[k] = v; }
  if (ms.some((q) => q.stemValues)) m.stemValues = (ms[0].stemValues || []).map((_, i) => blend(ms.map((q) => (q.stemValues || [])[i])));
  delete m.customParams; const mcp = (ms[nearest] && ms[nearest].customParams) || []; if (mcp.length) m.customParams = clone(mcp.filter((c) => c.name !== 'Axis Location'));
  pj.masters = [m];
  if (inst.familyName) pj.familyName = inst.familyName;
  pj.instances = [{ name, loc: locs[0], ...(locs.length > 1 ? { locs: locs.slice() } : {}), weightClass: inst.weightClass || 400, ...(inst.widthClass ? { widthClass: inst.widthClass } : {}), ...(inst.isBold ? { isBold: true } : {}), ...(inst.isItalic ? { isItalic: true } : {}) }];
  // Instanz-Parameter wandern in die Schrift (wie bei Glyphs: die neue Datei ist schon „die Instanz“)
  const icp = (inst.customParams || []).filter((c) => c && !c.disabled && !['Axis Location', 'fileName', 'Export Folder'].includes(c.name));
  if (icp.length) pj.customParams = icp.concat((pj.customParams || []).filter((c) => !icp.some((x) => x.name === c.name)));
  delete pj.vfSettings; delete pj.masterParams;
  // Kerning: Werte je Master gewichtet
  for (const e of pj.kerning || []) if (e.mv) { const v = blend(ms.map((q) => e.mv[q.name] ?? e.value ?? 0)); e.value = Math.round(v || 0); delete e.mv; }
  const rm = new Set(String(inst.removeGlyphs || '').split(/[\s,]+/).filter(Boolean));
  const glyphs = []; let bad = 0;
  for (const g0 of font.glyphs) {
    if (rm.has(g0.name)) continue;
    const g = clone(g0); const r = interpolateGlyph(g0.name, locs); if (r && r.incompatible) bad++;
    const L = r ? clone(r.layer) : clone(g0.layers[ms[nearest].name] || { width: 600, paths: [], components: [], anchors: [] }); delete L.meta; delete L.assoc;
    g.layers = { [name]: L }; delete g.extraLayers; delete g.extraMetrics; glyphs.push(g);
  }
  return { font: new Font(pj, glyphs), incompatible: bad };
}

function fileBase(inst, fam) { const fn = (inst.customParams || []).find((c) => c && c.name === 'fileName' && !c.disabled); return (fn ? String(fn.value) : (fam + '-' + (inst.name || 'Regular'))).replace(/[^\w\- .]+/g, '').replace(/\s+/g, ''); }

export function generateInstanceFiles(font, insts) {
  const fam = (font.project.familyName || 'Font').replace(/\s+/g, ''); const enc = new TextEncoder(); const files = []; const notes = [];
  for (const it of insts) { const { font: f, incompatible } = instanceFont(font, it); files.push({ name: fileBase(it, fam) + '.glyphs', text: buildGlyphsText(f) }); if (incompatible) notes.push(it.name + ': ' + incompatible + ' incompatible glyph(s) copied from the nearest master'); }
  return { files: files.map((x) => ({ name: x.name, text: x.text, data: enc.encode(x.text) })), notes };
}

async function generateDlg() {
  const f = app.font; const insts = (f.project.instances || []); if (!insts.length) { toast('The font has no instances. Add them in Font Info › Exports.', 'err', 3500); return; }
  const body = '<p>Each instance becomes its own .glyphs file with one master, interpolated at the instance’s position.</p><div class="giList" style="max-height:260px;overflow:auto;display:grid;gap:4px">' +
    insts.map((it, i) => '<label class="chk"><input type="checkbox" data-gi="' + i + '"' + (it.exports === false ? '' : ' checked') + '> ' + esc(it.name || 'Instance') + '</label>').join('') + '</div>';
  const r = await dialog('Generate Instances', body, [{ label: 'Cancel' }, { label: 'Generate', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const pick = [...document.querySelectorAll('[data-gi]')].filter((x) => x.checked).map((x) => insts[+x.dataset.gi]);
  if (!pick.length) { toast('No instance chosen.', 'err'); return; }
  run(pick);
}
function run(pick) {
  const { files, notes } = generateInstanceFiles(app.font, pick);
  if (files.length === 1) download(files[0].name, files[0].text, 'text/plain');
  else download((app.font.project.familyName || 'Font').replace(/\s+/g, '') + '-Instances.zip', zipStore(files.map((x) => ({ name: x.name, data: x.data }))), 'application/zip');
  toast(files.length + ' instance file(s) generated' + (notes.length ? '. ' + notes.join('; ') : '.'), notes.length ? 'warn' : 'ok', 4000);
}

export function initGenerateInstances(replaceCmd) {
  replaceCmd('generateInstances', 'File', 'Generate Instances', '', () => generateDlg(), { enabled: () => !!app.font, syn: 'instances glyphs files interpolate static masters' });
  window.__ffGI = { instanceFont, generateInstanceFiles, run };
}
