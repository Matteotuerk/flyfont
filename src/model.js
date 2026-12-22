// Ductus – Datenmodell
// Eine Schrift = Projekt-Einstellungen (wie die Engine sie kennt) + Glyphen mit Ebenen pro Master.
// Koordinaten sind absolut wie in Glyphs: x = 0 ist der linke Rand der Dickte, LSB = linke Kante der Umrisse.
// Pfad: { closed, pts: [{ a:[x,y], l:[x,y], r:[x,y], smooth }] }  (l/r = Griffe; ohne Griff gleich a)
import * as GW from '../engine/fontbuilder.js';
import { withStrokes } from './monoline.js';
import { colorContours, cpalPalettes } from './colorfont.js';

export const clone = (o) => JSON.parse(JSON.stringify(o));
const r2 = (v) => Math.round(v * 100) / 100;

export function newLayer(width = 600) { return { width, paths: [], components: [], anchors: [] }; }

export class Font {
  constructor(project, glyphs) {
    this.project = project;
    this.glyphs = glyphs; // [{ name, unicode, layers:{ master:{width,paths,components,anchors} }, keys:{lsb,rsb}, leftGroup, rightGroup, export }]
    this.rev = 0; // steigt bei jeder Änderung (für Neuzeichnen, Autosave)
    this.reindex();
  }
  get masters() { return this.project.masters.map((m) => m.name); }
  /* angezeigter Master-Name: m.name ist der eindeutige interne Schlüssel (wie die Master-ID in Glyphs), m.label der Name, der doppelt vorkommen darf */
  masterLabel(k) { const m = (this.project.masters || []).find((x) => x.name === k); return (m && m.label) || k; }
  reindex() { this.byName = new Map(this.glyphs.map((g) => [g.name, g])); this.byUni = new Map(); for (const g of this.glyphs) { if (g.unicode != null) this.byUni.set(g.unicode, g); for (const u of g.moreUnicodes || []) if (!this.byUni.has(u)) this.byUni.set(u, g); } }
  glyph(name) { return this.byName.get(name); }
  layer(name, master) { const g = this.byName.get(name); if (!g) return null; if (!g.layers[master]) { if (!this.masters.includes(master)) return null; g.layers[master] = newLayer(this.defaultWidth(g)); } return g.layers[master]; }
  // Ebenen-Schlüssel: Mastername oder Sonder-Ebene (Brace „{500}“, Bracket „Bold [600‹]“, Smart-Pol „Regular #Breite=oben“, Sicherung „~…“)
  masterOfKey(name, key) { if (this.masters.includes(key)) return key; const g = this.byName.get(name); const L = g && g.layers[key]; return (L && L.meta && L.meta.master) || this.masters[0]; }
  defaultWidth(g) { if (g && g.name === 'space') return 250; const d = (this.project.customParams || []).find((c) => c && c.name === 'Default Layer Width' && !c.disabled); return d && +d.value > 0 ? +d.value : 600; }
  touch() { this.rev++; }
  glyphForChar(ch) {
    const cp = ch.codePointAt(0); const g = this.byUni.get(cp); if (g) return g.name;
    return GW.normalizeName(ch) || GW.glyphNameFor(ch) || 'uni' + cp.toString(16).toUpperCase().padStart(4, '0');
  }
  addGlyph(name, at) {
    if (this.byName.has(name)) return this.byName.get(name);
    const info = GW.glyphInfo(name) || {};
    const um = /^(?:uni([0-9A-F]{4})|u([0-9A-F]{5,6}))$/.exec(name); const g = { name, unicode: info.unicode != null ? info.unicode : um ? parseInt(um[1] || um[2], 16) : null, layers: {}, keys: {}, leftGroup: '', rightGroup: '' };
    for (const m of this.masters) g.layers[m] = newLayer(this.defaultWidth(g));
    if (at == null) this.glyphs.push(g); else this.glyphs.splice(at, 0, g);
    this.reindex(); this.touch(); return g;
  }
  removeGlyph(name) { const i = this.glyphs.findIndex((g) => g.name === name); if (i >= 0) { this.glyphs.splice(i, 1); this.reindex(); this.touch(); } return i; }

  // ---- Geometrie inkl. Komponenten ----
  // Liefert alle Pfade einer Ebene, Komponenten aufgelöst (für Zeichnen, Maße, Export)
  flatPaths(name, master, depth = 0) {
    const L = this.layer(name, master); if (!L) return [];
    const out = withStrokes(partsHook.apply ? partsHook.apply(this, name, master, L) : L.paths).slice();
    const mk = this.masterOfKey(name, master);
    let masked = false;
    if (depth < 8) for (const c of L.components) {
      const sub = this.smartPaths(c, mk) || this.flatPaths(c.ref, mk, depth + 1); const t = compMatrix(c); const at = c.attr || {};
      for (const P of sub) { const q = transformPath(+at.reverse ? reversePath(P) : P, t); if (+at.mask) { q.attr = { mask: 1 }; masked = true; } out.push(q); }
    }
    return masked ? withStrokes(out) : out;
  }
  // Smart-Komponente: Teil-Glyphe mit Pol-Ebenen, Werte je Komponente (c.piece)
  smartPaths(c, master) {
    const g = this.byName.get(c.ref); const axes = g && g.extra && g.extra.smartAxes; if (!axes || !axes.length) return null;
    const L = g.layers[master]; if (!L) return null;
    const toRaw = (paths) => ({ contours: paths.map((P) => ({ pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r })) })), anchors: [] });
    const raw = { name: g.name, layers: { [master]: toRaw(L.paths) } };
    for (const k in g.layers) if (k.startsWith(master + ' #')) raw.layers[k] = toRaw(g.layers[k].paths);
    try { const geo = GW.smartGeomAt(raw, axes, c.piece || {}, [{ name: master, loc: 0 }], 0); return geo.contours.map((ct, i) => ({ closed: L.paths[i] ? L.paths[i].closed : true, pts: ct.pts.map((q) => ({ a: q.a, l: q.l, r: q.r })) })); } catch (e) { return null; }
  }
  // Glyphs-Parameter „Get Hints From Master“ (Name oder ID): aus diesem Master kommen die Hints für alle Instanzen, sonst aus dem ersten
  hintMaster() { const P = this.project || {}; const c = (P.customParams || []).find((x) => x && x.name === 'Get Hints From Master' && !x.disabled); if (c) { const v = String(c.value); const i = (P.masters || []).findIndex((m) => m.id === v || m.name === v); if (i >= 0 && this.masters[i]) return this.masters[i]; if (this.masters.includes(v)) return v; } return this.masters[0]; }
  bounds(name, master) { return pathsBounds(this.flatPaths(name, master)); }
  lsb(name, master) { const b = this.bounds(name, master); return b ? b.xMin : null; }
  rsb(name, master) { const b = this.bounds(name, master); const L = this.layer(name, master); return b ? L.width - b.xMax : null; }

  // ---- Austausch mit der Engine ----
  static fromEngine(res) {
    const project = clone(res.project);
    if (!project.masters || !project.masters.length) project.masters = [{ name: res.masters && res.masters[0] || 'Regular', loc: 400 }];
    const masters = project.masters.map((m) => m.name);
    const rawBy = new Map(res.raws.map((r) => [r.name, r]));
    const names = []; const seen = new Set();
    for (const n of (project.glyphOrder && project.glyphOrder.length ? project.glyphOrder : [])) if (!seen.has(n)) { seen.add(n); names.push(n); }
    for (const r of res.raws) if (!seen.has(r.name)) { seen.add(r.name); names.push(r.name); }
    for (const n of Object.keys(project.glyphSettings || {})) if (!seen.has(n)) { seen.add(n); names.push(n); }
    // Dickten über die Engine bestimmen (beachtet Metrik-Schlüssel wie Glyphs)
    const adv = {};
    for (const m of project.masters) {
      try { const b = GW.buildFont({ ...project, removeOverlap: false, autoComposites: false, psHinting: false, psStemHints: false, autoFeatures: false, features: '', kerning: [] }, res.raws, { instance: { name: m.name, loc: m.loc, locs: m.locs } }); adv[m.name] = b.metrics || {}; } catch (e) { adv[m.name] = {}; }
    }
    const glyphs = names.map((name) => {
      const s = (project.glyphSettings || {})[name] || {}; const raw = rawBy.get(name);
      const info = GW.glyphInfo(name) || {};
      let uni = info.unicode != null ? info.unicode : null;
      let moreUni = null;
      if (s.unicode) { const all = String(s.unicode).split(/[ ,]+/).map((x) => parseInt(x.replace(/^U\+/i, ''), 16)).filter((v) => !isNaN(v)); /* mehrere Unicodes je Glyphe wie Glyphs; der aus dem Namen kommt zuerst */
        if (all.length && info.unicode != null && !name.includes('.') && !all.includes(info.unicode)) all.unshift(info.unicode); if (all.length) { uni = all[0]; if (all.length > 1) moreUni = all.slice(1); } }
      const g = { name, unicode: uni, layers: {}, keys: {}, leftGroup: s.leftGroup || '', rightGroup: s.rightGroup || '', topGroup: s.topGroup || '', bottomGroup: s.bottomGroup || '' };
      if (moreUni) g.moreUnicodes = moreUni;
      if (s.export === false) g.export = false; else if (s.export === true) g.export = true;
      for (const k of ['lsb', 'rsb', 'width']) if (typeof s[k] === 'string' && /^=/.test(s[k])) g.keys[k] = s[k];
      for (const k of Object.keys(raw ? raw.layers : {}).concat(Object.keys(s.components || {}))) if (!masters.includes(k) && !g.extraLayers) g.extraLayers = {};
      for (const m of masters) {
        const RL = raw && raw.layers[m];
        const L = newLayer(600);
        if (RL) {
          // Glyphs schreibt den Startpunkt eines geschlossenen Pfades zuletzt – bei Ductus steht er vorne
          L.paths = (RL.contours || []).map((c) => { const pts = c.pts.map((p) => ({ a: p.a.slice(), l: (p.l || p.a).slice(), r: (p.r || p.a).slice(), smooth: !!p.smooth || isSmooth(p) })); if (!c.open && pts.length > 1) pts.unshift(pts.pop()); return { closed: !c.open, pts }; });
          L.anchors = (RL.anchors || []).map((a) => ({ name: a.name, x: +a.x, y: +a.y }));
        }
        L.components = ((s.components || {})[m] || []).map((c) => ({ ...c }));
        const me = adv[m][name]; const mm = (s.masterMetrics || {})[m] || {};
        L.width = me && me.advance != null ? me.advance : (+mm.width || 600);
        if (me && me.dx) shiftLayer(L, me.dx);
        g.layers[m] = L;
      }
      // Sonder-Ebenen (Brace/Bracket/Smart) als bearbeitbare Ebenen; Unbekanntes unverändert mitführen
      if (raw) for (const k of Object.keys(raw.layers)) if (!masters.includes(k)) {
        if (GW.isSpecialLayer(k)) { g.layers[k] = rawToLayer(raw.layers[k], (s.masterMetrics || {})[k], specialMeta(k, project.masters)); continue; }
        (g.extraLayers = g.extraLayers || {})[k] = clone(raw.layers[k]);
      }
      if (g.extraLayers && !Object.keys(g.extraLayers).length) delete g.extraLayers;
      if (s.masterMetrics) for (const k in s.masterMetrics) if (!masters.includes(k) && !g.layers[k]) { (g.extraMetrics = g.extraMetrics || {})[k] = clone(s.masterMetrics[k]); }
      // Übrige Einstellungen (Hints, Farbe, …) behalten
      const rest = { ...s }; for (const k of ['lsb', 'rsb', 'width', 'masterMetrics', 'components', 'leftGroup', 'rightGroup', 'topGroup', 'bottomGroup', 'unicode', 'mode', 'lsbNum', 'rsbNum']) delete rest[k];
      if (Object.keys(rest).length) g.extra = rest;
      return g;
    });
    project.glyphSettings = {};
    const f = new Font(project, glyphs);
    f.warnings = res.warnings || [];
    return f;
  }

  toEngine(opts = {}) {
    const project = clone(this.project);
    project.glyphSettings = {}; project.glyphOrder = this.glyphs.map((g) => g.name);
    const raws = []; let anyColor = false;
    for (const g of this.glyphs) {
      const s = { ...(g.extra || {}) };
      if (g.leftGroup) s.leftGroup = g.leftGroup; if (g.rightGroup) s.rightGroup = g.rightGroup; if (g.topGroup) s.topGroup = g.topGroup; if (g.bottomGroup) s.bottomGroup = g.bottomGroup;
      const info = GW.glyphInfo(g.name) || {};
      if (g.unicode != null && (g.unicode !== info.unicode || (g.moreUnicodes && g.moreUnicodes.length))) s.unicode = [g.unicode, ...(g.moreUnicodes || [])].map((u) => u.toString(16).toUpperCase().padStart(4, '0')).join(' ');
      if (g.export === false) s.export = false; else if (g.export === true) s.export = true;
      { const cx = {}; for (const L of Object.values(g.layers)) for (const an of (L && L.anchors) || []) if (an.context && String(an.name)[0] === '*') cx[an.name] = an.context; if (Object.keys(cx).length) s.anchorContexts = cx; } /* Anchor Context (*-Anker) */
      s.masterMetrics = {}; const comps = {}; let anyComp = false;
      const raw = { name: g.name, layers: {} };
      const mixed = this.masters.some((m) => g.layers[m] && g.layers[m].paths.length && g.layers[m].components.length);
      for (const m of this.masters) {
        const L = g.layers[m] || newLayer(this.defaultWidth(g));
        const flat = !opts.save && (mixed || L.components.some((c) => c.attr && (+c.attr.mask || +c.attr.reverse))); // Mask/Reverse-Komponenten und Glyphen mit Pfaden UND Komponenten: aufgelöst exportieren (sonst gingen die Komponenten verloren)
        const PP = flat ? this.flatPaths(g.name, m) : L.parts && L.parts.length && partsHook.apply ? withStrokes(partsHook.apply(this, g.name, m, L)) : withStrokes(L.paths); // Bauteile angewendet (Export)
        const cc = opts.save ? null : colorContours(this, g, m); if (cc) anyColor = true;
        raw.layers[m] = { contours: cc || PP.map((P) => ({ pts: P.pts.map((p) => ({ a: p.a.slice(), l: p.l.slice(), r: p.r.slice() })), ...(P.closed ? {} : { open: true }) })), anchors: L.anchors.map((a) => ({ ...a })) };
        if (L.components.length && !cc && !flat) { comps[m] = L.components.map((c) => ({ ...c })); anyComp = true; }
        const b = this.bounds(g.name, m);
        const compOnly = L.components.length && !L.paths.length;
        s.masterMetrics[m] = b && !compOnly ? { lsb: String(r2(b.xMin)), rsb: String(r2(L.width - b.xMax)), lsbNum: r2(b.xMin), rsbNum: r2(L.width - b.xMax) } : { width: String(r2(L.width)) };
      }
      if (g.extraLayers) for (const k in g.extraLayers) raw.layers[k] = clone(g.extraLayers[k]);
      // Sonder-Ebenen: Umrisse samt Komponenten (aufgelöst) und Bauteilen; Sicherungs-Ebenen gehen nicht in die Schrift
      for (const k in g.layers) {
        if (this.masters.includes(k)) continue; const L = g.layers[k]; if (!L.meta || L.meta.kind === 'backup') continue;
        raw.layers[k] = { contours: this.flatPaths(g.name, k).map((P) => ({ pts: P.pts.map((p) => ({ a: p.a.slice(), l: p.l.slice(), r: p.r.slice() })), ...(P.closed ? {} : { open: true }) })), anchors: L.anchors.map((a) => ({ ...a })), ...(opts.save || !L.components.length ? {} : { flat: true }) }; /* Komponenten schon aufgelöst: der Export setzt sie nicht noch einmal dazu */
        if (L.meta.kind === 'smart') raw.layers[k].width = L.width;
        const b = this.bounds(g.name, k);
        s.masterMetrics[k] = b ? { lsb: String(r2(b.xMin)), rsb: String(r2(L.width - b.xMax)), lsbNum: r2(b.xMin), rsbNum: r2(L.width - b.xMax) } : { width: String(r2(L.width)) };
      }
      if (!opts.save && rawHook.fn) rawHook.fn(this, g, raw, s);
      if (g.extraMetrics) Object.assign(s.masterMetrics, clone(g.extraMetrics));
      { const hvOf = (L0) => { const hv = { h: [], v: [], ref: { h: [], v: [] } }; // Stamm-Hints für den Export (CFF), mit Punkt-Bezug für Instanzen
        for (const h of ((L0 && L0.hints) || []).filter((x) => x.ghost && !x.raw)) { if (h.free) { (hv.g = hv.g || []).push([+h.free[0] || 0, h.ghost === 'top']); continue; } const a = L0.paths[h.o[0]] && L0.paths[h.o[0]].pts[h.o[1]]; if (a) (hv.g = hv.g || []).push([a.a[1], h.ghost === 'top']); }
        for (const h of ((L0 && L0.hints) || []).filter((x) => !x.raw && !x.ghost && !x.tt)) { if (h.free) { const p0 = +h.free[0] || 0, w0 = +h.free[1] || 0; hv[h.h ? 'h' : 'v'].push([p0, p0 + w0]); hv.ref[h.h ? 'h' : 'v'].push(null); continue; } /* freie Werte (hinttool) */ const a = L0.paths[h.o[0]] && L0.paths[h.o[0]].pts[h.o[1]], b = L0.paths[h.t[0]] && L0.paths[h.t[0]].pts[h.t[1]]; if (!a || !b) continue; if (h.h) hv.h.push([a.a[1], b.a[1]]); else hv.v.push([a.a[0], b.a[0]]); hv.ref[h.h ? 'h' : 'v'].push([h.o[0], h.o[1], h.t[0], h.t[1]]); }
        return hv.h.length || hv.v.length || hv.g ? hv : null; };
        const hm = this.hintMaster(); const hv = hvOf(g.layers[hm]); if (hv) s.hints = hv; else delete s.hints;
        /* Alternate- und Intermediate-Ebenen des Hint-Masters mit eigenen Hints (Handbuch F31) */
        const alt = {}; for (const k in g.layers) { const L = g.layers[k]; if (this.masters.includes(k) || !L.meta || L.meta.kind === 'backup' || (L.meta.master && L.meta.master !== hm && !/\{/.test(k)) || !(L.hints || []).length) continue; const h2 = hvOf(L); if (h2) alt[k] = h2; }
        if (Object.keys(alt).length) s.hintsAlt = alt; else delete s.hintsAlt; }
      if (anyComp) { s.components = comps; if (!g.layers[this.masters[0]].paths.length) s.mode = 'components'; }
      const m0 = s.masterMetrics[this.masters[0]] || {};
      if (m0.lsb !== undefined) { s.lsb = m0.lsb; s.rsb = m0.rsb; } else s.width = m0.width;
      project.glyphSettings[g.name] = s;
      raws.push(raw);
    }
    if (anyColor) { project.colorFont = true; const cp = cpalPalettes(this.project); if (cp) project.cpalPalettes = cp; }
    return { project, raws };
  }

  static create(familyName = 'Untitled') {
    const project = clone(GW.DEFAULT_PROJECT);
    Object.assign(project, { familyName, masters: [{ name: 'Regular', loc: 400 }], instances: [{ name: 'Regular', loc: 400, weightClass: 400 }], autoComposites: false, overshoot: 20 }); // Overshoots wie gewünscht mit 20 voreingestellt (Font Info › Masters änderbar)
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
      'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
      'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
      'space', 'period', 'comma', 'colon', 'semicolon', 'exclam', 'question', 'hyphen', 'quotesingle', 'quotedbl', 'parenleft', 'parenright'];
    const f = new Font(project, []);
    for (const n of names) f.addGlyph(n);
    f.rev = 0;
    return f;
  }
}

// Hook für Bauteile (Ecken-, Kappen-, Segment-Komponenten, Pinsel): src/parts.js setzt apply(font, name, key, L) → Pfade
export const partsHook = { apply: null };
/* layers.js: Master-Ebene als Alternate beim Export umsetzen */
export const rawHook = { fn: null };
// Sonder-Ebene aus dem Engine-Format
export function specialMeta(key, masters) {
  const b = GW.braceLocs(key); if (b) { let best = masters[0], d0 = Infinity; for (const m of masters) { const l = m.locs && m.locs.length ? m.locs : [m.loc]; const d = l.reduce((s2, v, i) => s2 + Math.abs(+v - (b[i] != null ? b[i] : +v)), 0); if (d < d0) { d0 = d; best = m; } } return { kind: 'brace', master: best && best.name }; }
  const sp = GW.smartPoleInfo(key); if (sp) return { kind: 'smart', master: sp.master };
  const br = GW.bracketInfo(key); if (br) return { kind: 'bracket', master: br.master };
  return { kind: 'backup', master: masters[0] && masters[0].name };
}
export function rawToLayer(RL, mm, meta) {
  const L = newLayer(600);
  L.paths = (RL.contours || []).map((c) => { const pts = c.pts.map((p) => ({ a: p.a.slice(), l: (p.l || p.a).slice(), r: (p.r || p.a).slice(), smooth: !!p.smooth || isSmooth(p) })); if (!c.open && pts.length > 1) pts.unshift(pts.pop()); return { closed: !c.open, pts }; });
  L.anchors = (RL.anchors || []).map((a) => ({ name: a.name, x: +a.x, y: +a.y }));
  const b = pathsBounds(L.paths);
  if (RL.width != null) L.width = +RL.width; else if (mm && mm.width != null && !b) L.width = +mm.width; else if (mm && b && mm.rsb != null && !isNaN(+mm.rsb)) L.width = Math.round((b.xMax + +mm.rsb) * 100) / 100; else if (mm && mm.width != null) L.width = +mm.width;
  L.meta = meta; return L;
}
function isSmooth(p) {
  const d1 = [p.a[0] - p.l[0], p.a[1] - p.l[1]], d2 = [p.r[0] - p.a[0], p.r[1] - p.a[1]];
  const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); if (l1 < 0.01 || l2 < 0.01) return false;
  return Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) / (l1 * l2) < 0.02 && d1[0] * d2[0] + d1[1] * d2[1] > 0;
}
function shiftLayer(L, dx) { for (const P of L.paths) for (const p of P.pts) for (const k of ['a', 'l', 'r']) p[k][0] += dx; for (const a of L.anchors) a.x += dx; }

export function compMatrix(c) {
  // Glyphs: Skalierung, Drehung (Grad), Verschiebung
  const sx = c.sx != null ? +c.sx : (c.scale ? +c.scale[0] : 1), sy = c.sy != null ? +c.sy : (c.scale ? +c.scale[1] : 1);
  const ang = (+c.angle || 0) * Math.PI / 180, co = Math.cos(ang), si = Math.sin(ang);
  const kx = c.slant ? Math.tan((+c.slant[0] || 0) * Math.PI / 180) : 0, ky = c.slant ? Math.tan((+c.slant[1] || 0) * Math.PI / 180) : 0; // danach schrägstellen (Glyphs 3 slant)
  return [sx * co + kx * sx * si, ky * sx * co + sx * si, -sy * si + kx * sy * co, -ky * sy * si + sy * co, +c.x || 0, +c.y || 0];
}
// Richtung umkehren (Komponente mit „Reverse“)
/* Handbuch B101: Glyphen mit „_“ am Anfang exportieren standardmäßig nicht (Häkchen aus); ausdrücklich angehakt = export: true */
export const isExported = (g) => !!g && (g.export === true || (g.export !== false && !String(g.name).startsWith('_')));
export const setExported = (g, on) => { if (String(g.name).startsWith('_')) { if (on) g.export = true; else delete g.export; } else if (on) delete g.export; else g.export = false; };
export function reversePath(P) { return { ...P, pts: P.pts.slice().reverse().map((p) => ({ ...p, l: p.r, r: p.l })) }; }
export function applyM(m, p) { return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; }
export function transformPath(P, m) { return { closed: P.closed, pts: P.pts.map((p) => ({ a: applyM(m, p.a), l: applyM(m, p.l), r: applyM(m, p.r), smooth: p.smooth })) }; }

// Genaue Grenzen (Bézier-Extrempunkte)
export function pathsBounds(paths) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const P of paths) {
    const n = P.pts.length;
    for (let i = 0; i < n; i++) {
      const p = P.pts[i]; add(p.a[0], p.a[1]);
      if (!P.closed && i === n - 1) break;
      const q = P.pts[(i + 1) % n];
      for (let d = 0; d < 2; d++) for (const t of cubicExtrema(p.a[d], p.r[d], q.l[d], q.a[d])) { const pt = bezPt(p.a, p.r, q.l, q.a, t); add(pt[0], pt[1]); }
    }
  }
  return x0 === Infinity ? null : { xMin: x0, yMin: y0, xMax: x1, yMax: y1 };
}
export function bezPt(p0, p1, p2, p3, t) { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; }
function cubicExtrema(a, b, c, d) {
  const A = -a + 3 * b - 3 * c + d, B = 2 * (a - 2 * b + c), C = b - a; const out = [];
  if (Math.abs(A) < 1e-12) { if (Math.abs(B) > 1e-12) out.push(-C / B); }
  else { const disc = B * B - 4 * A * C; if (disc >= 0) { const s = Math.sqrt(disc); out.push((-B + s) / (2 * A), (-B - s) / (2 * A)); } }
  return out.filter((t) => t > 0 && t < 1);
}

// Kerning-Wert zwischen zwei Glyphen in einem Master (Gruppen wie Glyphs: @Gruppe)
/* senkrechtes Kerning (Glyphs kerningVertical): obere Glyphe über ihre untere Gruppe, untere über ihre obere Gruppe */
export function vertKernEntry(font, top, bottom) { const T = font.glyph(top), B = font.glyph(bottom); if (!T || !B) return null;
  const tk = ['@' + (T.bottomGroup || '\u0000'), top], bk = ['@' + (B.topGroup || '\u0000'), bottom]; let best = null, score = -1;
  for (const k of font.project.vertKerning || []) { const ti = tk.indexOf(k.left), bi = bk.indexOf(k.right); if (ti < 0 || bi < 0) continue; if (ti + bi > score) { score = ti + bi; best = k; } }
  return best; }
export function vertKernValue(font, top, bottom, master) { const e = vertKernEntry(font, top, bottom); if (!e) return 0; const v = e.mv && e.mv[master] != null ? e.mv[master] : e.value; return +v || 0; }
export function kernValue(font, left, right, master, rtl) { /* rtl: Rechts-nach-links-Paar (logische Reihenfolge; erste Glyphe über ihre linke Gruppe) */
  const L = font.glyph(left), R = font.glyph(right); if (!L || !R) return 0;
  const lk = ['@' + ((rtl ? L.leftGroup : L.rightGroup) || '\u0000'), left], rk = ['@' + ((rtl ? R.rightGroup : R.leftGroup) || '\u0000'), right];
  let best = null, score = -1;
  for (const k of font.project.kerning || []) { if (!!k.rtl !== !!rtl) continue;
    const li = lk.indexOf(k.left), ri = rk.indexOf(k.right); if (li < 0 || ri < 0) continue;
    const sc = li + ri; if (sc > score) { score = sc; best = k; }
  }
  if (!best) return 0;
  const v = best.mv && best.mv[master] != null ? best.mv[master] : best.value;
  return +v || 0;
}
