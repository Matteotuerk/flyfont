// File Format Version „Version 2“: das Glyphs-3-Dokument (vor dem Schreiben) in den Aufbau der Glyphs-2-Dateien umsetzen.
// Grundlage: öffentliche Beschreibung „GlyphsFileFormatv2.md“ aus dem GlyphsSDK. Was Version 2 nicht kennt, entfällt
// (Handbuch: „Some of the features new in Glyphs 4 cannot be stored in older format version.“).

const items = (v) => (v == null ? null : Array.isArray(v) ? v : Array.isArray(v.items) ? v.items : null);
const num = (x) => { const n = Math.round(+x * 1000) / 1000; return Object.is(n, -0) ? 0 : n; };
const pt = (v, def = [0, 0]) => { const a = items(v) || def; return '{' + num(a[0] || 0) + ', ' + num(a[1] || 0) + '}'; };
const NODE = { l: 'LINE', c: 'CURVE', o: 'OFFCURVE', q: 'QCURVE' };
const V2M = ['weightValue', 'widthValue', 'customValue', 'customValue1', 'customValue2', 'customValue3'];
const V2I = ['interpolationWeight', 'interpolationWidth', 'interpolationCustom', 'interpolationCustom1', 'interpolationCustom2', 'interpolationCustom3'];
const WEIGHT = { 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black' };
const WIDTH = { 1: 'Ultra Condensed', 2: 'Extra Condensed', 3: 'Condensed', 4: 'SemiCondensed', 5: 'Medium (normal)', 6: 'Semi Expanded', 7: 'Expanded', 8: 'Extra Expanded', 9: 'Ultra Expanded' };
const hex = (u) => Number(u).toString(16).toUpperCase().padStart(4, '0');

// Umlauf: Drehung/Skalierung/Neigung → Matrix wie Glyphs 2 „transform“
function matrix(sh) {
  const p = items(sh.pos) || [0, 0]; const s = items(sh.scale) || [1, 1]; const a = ((+sh.angle || 0) * Math.PI) / 180; const sl = items(sh.slant) || [0, 0];
  const c = Math.cos(a), si = Math.sin(a); const kx = Math.tan(((+sl[0] || 0) * Math.PI) / 180), ky = Math.tan(((+sl[1] || 0) * Math.PI) / 180);
  /* Reihenfolge wie Glyphs: skalieren, neigen, drehen, verschieben */
  const m11 = s[0] * c - s[0] * ky * si, m12 = s[0] * si + s[0] * ky * c, m21 = s[1] * kx * c - s[1] * si, m22 = s[1] * kx * si + s[1] * c;
  return '{' + [m11, m12, m21, m22, +p[0] || 0, +p[1] || 0].map(num).join(', ') + '}';
}
function guideV2(g) {
  const o = {}; for (const k of Object.keys(g)) { if (k === 'pos') o.position = pt(g.pos); else if (k === 'orientation') o.alignment = g[k]; else if (k === 'scale') continue; else o[k] = g[k]; }
  if (!o.position) o.position = '{0, 0}'; return o;
}
function hintV2(h) {
  const o = {}; for (const k of Object.keys(h)) { const v = h[k]; if ((k === 'origin' || k === 'target' || k === 'other1' || k === 'other2') && items(v)) o[k] = '{' + items(v).join(', ') + '}'; else if (k === 'place' && items(v)) o.place = pt(v); else if (k === 'scale' && items(v)) o.scale = pt(v); else o[k] = v; }
  return o;
}
function layerBody(L, out) {
  const paths = [], comps = [];
  for (const sh of L.shapes || []) {
    if (sh.ref != null) { const c = { name: sh.ref }; if (sh.alignment != null) c.alignment = sh.alignment; if (sh.anchor) c.anchor = sh.anchor; if (sh.locked) c.locked = sh.locked; if (sh.piece) c.piece = sh.piece;
      if (sh.pos || sh.scale || sh.angle || sh.slant) c.transform = matrix(sh); if (sh.userData) c.userData = sh.userData; comps.push(c); continue; }
    const nodes = (items(sh.nodes) || sh.nodes || []).map((n) => { const a = items(n) || []; const t = String(a[2] || 'l'); return num(a[0]) + ' ' + num(a[1]) + ' ' + (NODE[t[0]] || 'LINE') + (t[1] === 's' ? ' SMOOTH' : ''); });
    paths.push({ closed: sh.closed ? 1 : 0, nodes });
  }
  if (L.anchors && L.anchors.length) out.anchors = L.anchors.map((a) => Object.assign({ name: a.name }, { position: pt(a.pos) }));
  if (L.annotations && L.annotations.length) out.annotations = L.annotations.map((a) => { const o = {}; for (const k of Object.keys(a)) { if (k === 'pos') o.position = pt(a.pos); else o[k] = a[k]; } return o; });
  if (comps.length) out.components = comps;
  if (L.guides && L.guides.length) out.guideLines = L.guides.map(guideV2);
  if (L.hints && L.hints.length) out.hints = L.hints.map(hintV2);
  if (paths.length) out.paths = paths;
  if (L.backgroundImage) { const im = L.backgroundImage; const o = {}; for (const k of Object.keys(im)) { if (k === 'pos' || k === 'scale' || k === 'angle') continue; o[k] = k === 'crop' && items(im.crop) ? im.crop : im[k]; } if (im.pos || im.scale || im.angle) o.transform = matrix(im); out.backgroundImage = o; }
  return out;
}
function layerV2(L) {
  const o = {};
  if (L.associatedMasterId) o.associatedMasterId = L.associatedMasterId;
  if (L.background) o.background = layerBody(L.background, {});
  if (L.color != null) o.color = L.color;
  o.layerId = L.layerId;
  if (L.metricLeft) o.leftMetricsKey = L.metricLeft;
  if (L.metricRight) o.rightMetricsKey = L.metricRight;
  if (L.metricWidth) o.widthMetricsKey = L.metricWidth;
  let name = L.name; const at = L.attr || {};
  /* Zwischen- und Klammerebenen: Glyphs 2 liest sie nur am Namen; die Achsenregeln gehen vor */
  if (items(at.coordinates)) name = ((name || '').replace(/\s*\{[^}]*\}/g, '').trim() + ' {' + items(at.coordinates).map(num).join(', ') + '}').trim();
  if (items(at.axisRules) || (at.axisRules && typeof at.axisRules === 'object')) { const r = (items(at.axisRules) || [at.axisRules])[0] || {}; const base = (name || '').replace(/\s*[\[\]][^\[\]]*\]/g, '').trim();
    if (r.min != null) name = (base + ' [' + num(r.min) + ']').trim(); else if (r.max != null) name = (base + ' ]' + num(r.max) + ']').trim(); }
  if (name != null) o.name = name;
  layerBody(L, o);
  if (L.userData) o.userData = L.userData;
  { const ps = L.partSelection || at.smartComponentPoleMapping; if (ps) o.userData = Object.assign({}, o.userData || {}, { PartSelection: ps }); } /* Glyphs 2: Pol-Ebenen der Smart Components */
  if (at.colorPalette != null) o.name = 'Color ' + at.colorPalette; /* Glyphs 2: Farbebenen am Namen */
  if (+at.svg === 1 && !/^svg/.test(name || '')) o.name = 'svg';
  if (+at.color === 1 && name !== 'Color') o.name = 'Color'; /* volle Farbebene: Glyphs 2 kennt sie nicht, Ductus erkennt sie am Namen wieder */
  if (at.sbixSize != null && !/^iColor/.test(name || '')) o.name = 'iColor ' + at.sbixSize;
  if (L.visible) o.visible = L.visible;
  o.width = L.width != null ? L.width : 600;
  return o;
}
function glyphV2(g) {
  const o = {};
  for (const k of Object.keys(g)) {
    const v = g[k];
    if (k === 'layers') o.layers = (v || []).map(layerV2);
    else if (k === 'unicode') { const u = items(v) || [v]; o.unicode = u.map(hex).join(','); }
    else if (k === 'kernLeft') o.leftKerningGroup = v; else if (k === 'kernRight') o.rightKerningGroup = v;
    else if (k === 'kernTop') o.topKerningGroup = v; else if (k === 'kernBottom') o.bottomKerningGroup = v;
    else if (k === 'metricLeft') o.leftMetricsKey = v; else if (k === 'metricRight') o.rightMetricsKey = v; else if (k === 'metricWidth') o.widthMetricsKey = v;
    else if (k === 'metricTop') o.topMetricsKey = v; else if (k === 'metricBottom') o.bottomMetricsKey = v; else if (k === 'metricVertWidth') o.vertWidthMetricsKey = v;
    else if (k === 'case' || k === 'tags' || k === 'direction' || k === 'kernTopRTL') continue;
    else o[k] = v;
  }
  return o;
}

export function exportV2(d) {
  const o = { '.appVersion': '1342' };
  const axes = d.axes || [];
  const cps = (d.customParameters || []).slice();
  /* mehr als die klassische Gewichtsachse: Glyphs 2 merkt sich die Achsen im Parameter „Axes“ */
  if (axes.length && !(axes.length === 1 && axes[0].tag === 'wght' && (axes[0].name || 'Weight') === 'Weight') && !cps.some((c) => c.name === 'Axes')) cps.unshift({ name: 'Axes', value: axes.map((a) => ({ Name: a.name, Tag: a.tag })) });
  if (d.DisplayStrings) o.DisplayStrings = d.DisplayStrings;
  if (d.classes) o.classes = d.classes;
  /* Eigenschaften (Glyphs 3 „properties“) → Felder bzw. Parameter von Glyphs 2 */
  const prop = {}; for (const p of d.properties || []) { const v = p.value !== undefined ? p.value : ((p.values || []).find((x) => x.language === 'dflt' || x.language === 'ENG') || (p.values || [])[0] || {}).value; if (v !== undefined) prop[p.key] = v; }
  const PCP = { licenses: 'license', licenseURL: 'licenseURL', trademarks: 'trademark', descriptions: 'description', sampleTexts: 'sampleText', vendorID: 'vendorID', postscriptFontName: 'postscriptFontName', postscriptFullNames: 'postscriptFullName', compatibleFullNames: 'compatibleFullName', styleMapFamilyNames: 'styleMapFamilyName', variableStyleNames: 'variableStyleName', versionString: 'versionString', uniqueID: 'uniqueID' };
  for (const [k, n] of Object.entries(PCP)) if (prop[k] !== undefined && !cps.some((c) => c.name === n)) cps.push({ name: n, value: prop[k] });
  if (prop.copyrights !== undefined) o.copyright = prop.copyrights;
  if (cps.length) o.customParameters = cps;
  if (d.date) o.date = d.date;
  o.designer = prop.designers !== undefined ? prop.designers : d.designer || '';
  o.designerURL = prop.designerURL !== undefined ? prop.designerURL : d.designerURL || '';
  const st = d.settings || {};
  if (st.disablesAutomaticAlignment) o.disablesAutomaticAlignment = 1;
  if (st.disablesNiceNames) o.disablesNiceNames = 1;
  o.familyName = d.familyName || (prop.familyNames !== undefined ? prop.familyNames : 'Untitled');
  if (d.featurePrefixes) o.featurePrefixes = d.featurePrefixes;
  if (d.features) o.features = d.features.map((f) => { const x = {}; for (const k of Object.keys(f)) { if (k === 'tag') x.name = f.tag; else if (k === 'labels') continue; else x[k] = f[k]; } return x; });
  /* Master: Metriken, Zonen, Stämme, Achsenwerte und Hilfslinien wie in Glyphs 2 */
  const MD = d.metrics || []; const SD = d.stems || [];
  o.fontMaster = (d.fontMaster || []).map((m) => {
    const x = {}; const vals = m.metricValues || []; const zones = [];
    const get = (type) => { let i = MD.findIndex((md) => md.type === type && !md.filter && !md.name); if (i < 0) i = MD.findIndex((md) => md.type === type); return i < 0 ? null : vals[i] || {}; };
    for (const [t, k] of [['ascender', 'ascender'], ['cap height', 'capHeight'], ['x-height', 'xHeight'], ['baseline', null], ['descender', 'descender'], ['italic angle', 'italicAngle']]) {
      const v = get(t); if (!v) continue; if (k) x[k] = +v.pos || 0; if (t !== 'italic angle' && +v.over) zones.push('{' + num(+v.pos || 0) + ', ' + num(+v.over) + '}'); }
    MD.forEach((md, i) => { if (md.filter || md.name || ['ascender', 'cap height', 'x-height', 'baseline', 'descender', 'italic angle'].includes(md.type)) return; const v = vals[i] || {}; if (+v.over) zones.push('{' + num(+v.pos || 0) + ', ' + num(+v.over) + '}'); });
    if (zones.length) x.alignmentZones = zones;
    if (x.ascender == null) x.ascender = 800; if (x.capHeight == null) x.capHeight = 700; if (x.xHeight == null) x.xHeight = 500; if (x.descender == null) x.descender = -200;
    const av = items(m.axesValues) || m.axesValues || []; av.forEach((v, i) => { if (V2M[i]) x[V2M[i]] = +v; });
    if (m.customParameters) x.customParameters = m.customParameters;
    if (m.guides && m.guides.length) x.guideLines = m.guides.map(guideV2);
    const sv = m.stemValues || []; const hs = [], vs = []; SD.forEach((sd, i) => { if (sv[i] == null) return; (sd.horizontal ? hs : vs).push(+sv[i]); });
    if (hs.length) x.horizontalStems = hs; if (vs.length) x.verticalStems = vs;
    if (m.iconName) x.iconName = m.iconName;
    x.id = m.id; if (m.name) x.name = m.name;
    if (m.userData) x.userData = m.userData;
    if (m.visible) x.visible = m.visible;
    if (Object.values(WEIGHT).includes(String(m.name))) x.weight = m.name; /* Glyphs 2: Standard-Gewichtsname zusätzlich als weight */
    return x;
  });
  o.glyphs = (d.glyphs || []).map(glyphV2);
  if (st.gridLength != null) o.gridLength = st.gridLength;
  if (st.gridSubDivision != null) o.gridSubDivision = st.gridSubDivision;
  /* Instanzen: Achsenwerte → interpolationWeight/Width/Custom; Weight/Width Class als Namen */
  if (d.instances) o.instances = d.instances.filter((it) => it.type !== 'variable').map((it) => { /* Variable-Font-Einstellungen gibt es in Glyphs 2 nicht */
    const x = {}; const av = items(it.axesValues) || it.axesValues || [];
    for (const k of Object.keys(it)) {
      const v = it[k];
      if (k === 'axesValues' || k === 'type' || k === 'properties' || k === 'visible') continue;
      if (k === 'weightClass') { x.weightClass = typeof v === 'number' || /^\d+$/.test(String(v)) ? WEIGHT[+v] || 'Regular' : v; continue; }
      if (k === 'widthClass') { x.widthClass = typeof v === 'number' || /^\d+$/.test(String(v)) ? WIDTH[+v] || 'Medium (normal)' : v; continue; }
      x[k] = v;
    }
    av.forEach((v, i) => { if (V2I[i]) x[V2I[i]] = +v; });
    const ip = {}; for (const p of it.properties || []) { const v = p.value !== undefined ? p.value : ((p.values || []).find((q) => q.language === 'dflt' || q.language === 'ENG') || (p.values || [])[0] || {}).value; if (v !== undefined) ip[p.key] = v; }
    const ic = (x.customParameters || []).slice(); const IPC = { familyNames: 'familyName', styleNames: 'styleName', postscriptFontName: 'postscriptFontName', postscriptFullNames: 'postscriptFullName', styleMapFamilyNames: 'styleMapFamilyName', styleMapStyleNames: 'styleMapStyleName', compatibleFullNames: 'compatibleFullName' };
    for (const [k, n] of Object.entries(IPC)) if (ip[k] !== undefined && !ic.some((c) => c.name === n)) ic.push({ name: n, value: ip[k] });
    if (ic.length) x.customParameters = ic;
    return x;
  });
  if (st.keepAlternatesTogether) o.keepAlternatesTogether = 1;
  if (d.kerningLTR) o.kerning = d.kerningLTR;
  if (st.keyboardIncrement != null) o.keyboardIncrement = st.keyboardIncrement;
  if (st.keyboardIncrementBig != null) o.keyboardIncrementBig = st.keyboardIncrementBig;
  if (st.keyboardIncrementHuge != null) o.keyboardIncrementHuge = st.keyboardIncrementHuge;
  o.manufacturer = prop.manufacturers !== undefined ? prop.manufacturers : d.manufacturer || '';
  o.manufacturerURL = prop.manufacturerURL !== undefined ? prop.manufacturerURL : d.manufacturerURL || '';
  o.unitsPerEm = d.unitsPerEm || 1000;
  if (d.userData) o.userData = d.userData;
  o.versionMajor = d.versionMajor != null ? d.versionMajor : 1;
  o.versionMinor = d.versionMinor != null ? d.versionMinor : 0;
  if (d.kerningVertical) o.vertKerning = d.kerningVertical;
  return o;
}
