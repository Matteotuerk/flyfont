// UFO-3-Ordner und .designspace-Dateien lesen (Import wie in Glyphs: Datei → Öffnen … UFO/Designspace)
// readText(path) -> String|null, Pfade mit "/" getrennt.
import { DEFAULT_PROJECT, bounds, guessWeight } from './fontbuilder.js';
import { nodesToContour } from './glyphsfile.js';

const decode = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');
// XML-Property-List -> JS
export function parseXMLPlist(xml) {
  const toks = []; const re = /<(\/?)(\w+)\s*(\/?)>|([^<]+)/g; let m;
  const body = String(xml).replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g, '').replace(/<plist[^>]*>|<\/plist>/g, '');
  while ((m = re.exec(body))) { if (m[4] !== undefined) { if (m[4].trim()) toks.push({ text: decode(m[4]) }); } else toks.push({ close: !!m[1], tag: m[2], empty: !!m[3] }); }
  let i = 0;
  const val = () => {
    const t = toks[i++]; if (!t) return null;
    if (t.empty) return t.tag === 'true' ? true : t.tag === 'false' ? false : t.tag === 'dict' ? {} : t.tag === 'array' ? [] : '';
    if (t.tag === 'dict') { const o = {}; while (toks[i] && !(toks[i].close && toks[i].tag === 'dict')) { i++; const k = toks[i] && toks[i].text !== undefined ? toks[i++].text : ''; i++; o[k] = val(); } i++; return o; }
    if (t.tag === 'array') { const a = []; while (toks[i] && !(toks[i].close && toks[i].tag === 'array')) a.push(val()); i++; return a; }
    let text = ''; if (toks[i] && toks[i].text !== undefined) text = toks[i++].text; i++;
    if (t.tag === 'integer' || t.tag === 'real') return +text;
    return text;
  };
  return val();
}
const attrs = (s) => { const o = {}; s.replace(/([\w:.-]+)\s*=\s*"([^"]*)"/g, (m, k, v) => { o[k] = decode(v); return m; }); return o; };
export function parseGlif(xml) {
  const g = { name: '', width: 0, unicodes: [], contours: [], components: [], anchors: [], open: 0 };
  const top = xml.match(/<glyph\b([^>]*)>/); if (top) g.name = attrs(top[1]).name;
  const adv = xml.match(/<advance\b([^>]*)\/?>/); if (adv) g.width = +(attrs(adv[1]).width || 0);
  xml.replace(/<unicode\b([^>]*)\/?>/g, (m, a) => { g.unicodes.push(parseInt(attrs(a).hex, 16)); return m; });
  xml.replace(/<anchor\b([^>]*)\/?>/g, (m, a) => { const o = attrs(a); g.anchors.push({ name: o.name, x: +o.x, y: +o.y }); return m; });
  xml.replace(/<component\b([^>]*)\/?>/g, (m, a) => { const o = attrs(a); g.components.push({ base: o.base, x: +(o.xOffset || 0), y: +(o.yOffset || 0), sx: +(o.xScale || 1), sy: +(o.yScale || 1), xy: +(o.xyScale || 0), yx: +(o.yxScale || 0) }); return m; });
  xml.replace(/<contour\b[^>]*>([\s\S]*?)<\/contour>/g, (m, inner) => {
    const nodes = []; let open = false;
    const one = inner.match(/<point\b([^>]*)\/?>/g); if (one && one.length === 1) { const o = attrs(one[0].replace(/^<point\b|\/?>$/g, '')); if (o.name && (o.type || 'move') === 'move') { g.anchors.push({ name: o.name, x: +o.x, y: +o.y }); return m; } } /* UFO 2: Anker als Ein-Punkt-Kontur */
    inner.replace(/<point\b([^>]*)\/?>/g, (mm, a) => { const o = attrs(a); const t = o.type || 'offcurve'; if (t === 'move') open = true; nodes.push([+o.x, +o.y, { line: 'l', curve: 'c', qcurve: 'q', move: 'l', offcurve: 'o' }[t] || 'l']); return mm; });
    if (open) { g.open++; return m; }
    const c = nodesToContour({ nodes, closed: true }); if (c) g.contours.push(c);
    return m;
  });
  const lib = xml.match(/<lib>([\s\S]*?)<\/lib>/); if (lib) { try { g.lib = parseXMLPlist(lib[1]); } catch (e) {} }
  return g;
}
const dirOf = (p) => (/[\\/]/.test(p) ? p.replace(/[\\/][^\\/]*$/, '') : '');
const join = (a, b) => (a ? a.replace(/[\\/]+$/, '') + '/' : '') + b;

// Ein UFO lesen: {info, glyphs: {name: glif}, order, groups, kerning, features}
export function readUFO(path, readText) {
  const rd = (f) => readText(join(path, f));
  const info = rd('fontinfo.plist') ? parseXMLPlist(rd('fontinfo.plist')) : {};
  const lib = rd('lib.plist') ? parseXMLPlist(rd('lib.plist')) : {};
  const contents = parseXMLPlist(rd('glyphs/contents.plist') || '<dict/>') || {};
  const glyphs = {};
  for (const name in contents) { const x = rd('glyphs/' + contents[name]); if (x) { const g = parseGlif(x); g.name = g.name || name; glyphs[name] = g; } }
  const groups = rd('groups.plist') ? parseXMLPlist(rd('groups.plist')) : {};
  const kerning = rd('kerning.plist') ? parseXMLPlist(rd('kerning.plist')) : {};
  const features = rd('features.fea') || '';
  const order = (lib['public.glyphOrder'] || []).filter((n) => glyphs[n]).concat(Object.keys(glyphs).filter((n) => !(lib['public.glyphOrder'] || []).includes(n)));
  return { info, lib, glyphs, groups, kerning, features, order };
}

// Gruppennamen von UFO (public.kern1.X / @MMK_L_X) in Glyphs-Form übersetzen
function groupInfo(groups) {
  const right = {}, left = {}, rename = {};
  for (const gname in groups) {
    let side = 0, base = gname;
    if (gname.startsWith('public.kern1.')) { side = 1; base = gname.slice(13); } else if (gname.startsWith('public.kern2.')) { side = 2; base = gname.slice(13); }
    else if (/^@MMK_L_/.test(gname)) { side = 1; base = gname.slice(7); } else if (/^@MMK_R_/.test(gname)) { side = 2; base = gname.slice(7); }
    if (!side) continue;
    for (const g of groups[gname] || []) (side === 1 ? right : left)[g] = base;
    rename[gname] = '@' + base;
  }
  return { right, left, rename };
}

// Mehrere UFOs (Master) zu Projekt + Rohglyphen zusammenführen
export function ufosToProject(sources /* [{name, loc, ufo}] */, extra = {}) {
  const warnings = [];
  const first = sources[0].ufo, info = first.info;
  const project = Object.assign({}, DEFAULT_PROJECT, {
    familyName: info.familyName || 'Unbenannt', unitsPerEm: info.unitsPerEm || 1000,
    ascender: info.ascender !== undefined ? info.ascender : 800, descender: info.descender !== undefined ? info.descender : -200,
    capHeight: info.capHeight !== undefined ? info.capHeight : 700, xHeight: info.xHeight !== undefined ? info.xHeight : 500,
    italicAngle: info.italicAngle ? -info.italicAngle : 0,
    designer: info.openTypeNameDesigner || '', designerURL: info.openTypeNameDesignerURL || '', manufacturer: info.openTypeNameManufacturer || '',
    copyright: info.copyright || '', license: info.openTypeNameLicense || '',
    version: (info.versionMajor || 1) + '.' + String(info.versionMinor || 0).padStart(3, '0'),
    metricsMode: 'sidebearings', glyphSettings: {}, kerning: [], instances: extra.instances || [], masters: sources.length > 1 ? sources.map((s) => ({ name: s.name, loc: s.loc })) : [],
    features: first.features || '', glyphOrder: first.lib['public.glyphOrder'] || [],
  });
  if (extra.axis) { project.axes = [{ tag: extra.axis.tag, name: extra.axis.name }]; project.axisName = extra.axis.name; }
  const bz = info.postscriptBlueValues; if (bz && bz.length >= 2) project.overshoot = Math.abs(bz[0] - bz[1]);
  if (info.postscriptStdVW) project.stemV = info.postscriptStdVW[0]; if (info.postscriptStdHW) project.stemH = info.postscriptStdHW[0];
  const gi = groupInfo(first.groups);
  // Glyphen (Komponenten werden mit Position übernommen, wie aus .glyphs)
  const raws = [], compOnly = [];
  const resolve = (ufo, name, depth, tf) => {
    const g = ufo.glyphs[name]; const out = [];
    if (!g || depth > 8) return out;
    for (const c of g.contours) out.push(tf ? { ...c, pts: c.pts.map((p) => ({ a: tf(p.a), l: tf(p.l), r: tf(p.r) })) } : c);
    for (const k of g.components) {
      const t = (p) => { const x = k.sx * p[0] + k.yx * p[1] + k.x, y = k.xy * p[0] + k.sy * p[1] + k.y; return tf ? tf([x, y]) : [x, y]; };
      out.push(...resolve(ufo, k.base, depth + 1, t));
    }
    return out;
  };
  for (const name of first.order) {
    const s = {};
    if (gi.right[name]) s.rightGroup = gi.right[name];
    if (gi.left[name]) s.leftGroup = gi.left[name];
    const g0 = first.glyphs[name];
    if (g0.unicodes.length) s.unicode = g0.unicodes.map((u) => u.toString(16).toUpperCase().padStart(4, '0')).join(' ');
    const layers = {}; let maxW = 0; s.masterMetrics = {};
    const onlyComps = sources.every((src) => { const g = src.ufo.glyphs[name]; return g && !g.contours.length && g.components.length && g.components.every((k) => k.sx === 1 && k.sy === 1 && !k.xy && !k.yx && src.ufo.glyphs[k.base]); });
    if (onlyComps) { s.components = {}; for (const src of sources) s.components[src.name] = src.ufo.glyphs[name].components.map((k) => ({ ref: k.base, x: k.x, y: k.y })); }
    sources.forEach((src, i) => {
      const g = src.ufo.glyphs[name]; if (!g) { warnings.push('„' + name + '“ fehlt im Master ' + src.name + '.'); return; }
      if (g.open) warnings.push('„' + name + '“ (' + src.name + '): ' + g.open + ' offene(r) Pfad(e) übersprungen.');
      const contours = resolve(src.ufo, name, 0, null);
      layers[src.name] = { contours, anchors: g.anchors };
      const b = bounds(contours);
      maxW = Math.max(maxW, g.width, b ? Math.ceil(b.xMax) : 0);
      const e = { lsb: String(b ? Math.round(b.xMin) : 0), rsb: String(b ? Math.round(g.width - b.xMax) : g.width) };
      if (!b) e.width = String(g.width);
      if (i === 0) { s.lsb = e.lsb; s.rsb = e.rsb; if (!b) s.width = g.width; }
      if (sources.length > 1) s.masterMetrics[src.name] = e;
    });
    if (!Object.keys(s.masterMetrics).length) delete s.masterMetrics;
    project.glyphSettings[name] = s;
    if (onlyComps) compOnly.push(name); else raws.push({ name, artboardWidth: maxW, layers });
  }
  // Kerning je Master
  const pairs = {};
  for (const src of sources) {
    const gim = groupInfo(src.ufo.groups);
    for (const L in src.ufo.kerning) for (const R in src.ufo.kerning[L]) {
      const l = gim.rename[L] || L, r = gim.rename[R] || R;
      const key = l + '|' + r; (pairs[key] = pairs[key] || { left: l, right: r, mv: {} }).mv[src.name] = +src.ufo.kerning[L][R];
    }
  }
  for (const k in pairs) { const p = pairs[k]; p.value = p.mv[sources[0].name] !== undefined ? p.mv[sources[0].name] : Object.values(p.mv)[0]; if (sources.length < 2) delete p.mv; else for (const s of sources) if (p.mv[s.name] === undefined) p.mv[s.name] = 0; project.kerning.push(p); }
  if (/\b(include)\b/.test(project.features)) warnings.push('features.fea enthält include – bitte den eingebundenen Code direkt einfügen.');
  return { project, raws, warnings, masters: sources.map((s) => s.name), componentGlyphs: compOnly };
}

export function parseUFO(path, readText) {
  const ufo = readUFO(path, readText);
  return ufosToProject([{ name: ufo.info.styleName || 'Regular', loc: 400, ufo }]);
}
// .designspace (Version 4/5): Achse 1, Quellen = Master, Instanzen
export function parseDesignspace(path, readText) {
  const xml = readText(path); if (!xml) throw new Error('Designspace nicht lesbar');
  const axisM = xml.match(/<axis\b([^>]*)>/); const ax = axisM ? attrs(axisM[1]) : { tag: 'wght', name: 'Weight', default: 400 };
  const extraAxes = (xml.match(/<axis\b/g) || []).length - 1;
  const loc = (block) => { const m = block.match(/<dimension\b([^>]*)\/?>/); return m ? +(attrs(m[1]).xvalue || 0) : +(ax.default || 0); };
  const sources = [];
  xml.replace(/<source\b([^>]*?)(\/>|>([\s\S]*?)<\/source>)/g, (m, a, x, inner) => { const o = attrs(a); if (o.layer) return m; sources.push({ file: o.filename, name: o.stylename || o.name || 'Master ' + (sources.length + 1), loc: loc(inner || '') }); return m; });
  const instances = [];
  xml.replace(/<instance\b([^>]*?)(\/>|>([\s\S]*?)<\/instance>)/g, (m, a, x, inner) => { const o = attrs(a); instances.push({ name: o.stylename || 'Regular', loc: loc(inner || ''), weightClass: guessWeight(o.stylename || 'Regular') }); return m; });
  // Standard-Master zuerst (der mit dem Default-Wert)
  sources.sort((a, b) => (a.loc === +ax.default ? -1 : b.loc === +ax.default ? 1 : a.loc - b.loc));
  const base = dirOf(path);
  const res = ufosToProject(sources.map((s) => ({ name: s.name, loc: s.loc, ufo: readUFO(join(base, s.file), readText) })), { instances, axis: { tag: ax.tag || 'wght', name: ax.name || 'Weight' } });
  if (extraAxes > 0) res.warnings.push('Designspace hat ' + (extraAxes + 1) + ' Achsen – nur die erste wird übernommen.');
  return res;
}
