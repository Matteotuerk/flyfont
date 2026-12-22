// Ductus – Kontextmenü der Edit-Ansicht in der Reihenfolge von Glyphs (Rechtsklick mit gewähltem Punkt):
// Add Corner Component · Open Corner · Sharpen Corner · Lock Path · Reverse Selected Contours · Component from Selection |
// Make Node First · Reverse Contour | Add Component · Add Anchor · Add Horizontal/Vertical Hint · Add Guide · Autohint |
// Export · Locked | Set Glyph Color | Show Glyph in Font View · Copy Glyph Names ›. Eigenes (Super Smooth, Flip, Ghost …) je am Gruppenende.
import { app, activeLayer, activeGlyphName, editLayer, editFont, curTab, cmd, cmdById, hooks, toast, runCmd } from './app.js';
import { selNodes } from './main.js';
import { reverseContour } from '../engine/pathops.js';
import { findStems } from '../engine/pshint.js';
import { fitMenu } from './nodeview.js';
import { ctxPoint, evApi } from './editview.js';
import { sel as exSel } from './editextras.js';
import { guideShown } from './guidescope.js';
import { hasStroke } from './monoline.js';

const selPaths = () => [...new Set(selNodes().map(([ci]) => ci))];

function reverseSelected() { const cis = selPaths(); if (!cis.length) return; editLayer('Reverse Selected Contours', (L) => { for (const ci of cis) if (L.paths[ci]) L.paths[ci] = reverseContour(L.paths[ci]); }); }
// PostScript-Autohint für die Glyphe: Stämme wie beim Export suchen und als Hints an die Punkte hängen (Start fürs Bearbeiten)
function psAutohint() {
  const L = activeLayer(); if (!L) return; const hs = psHintsFor(L);
  if (!hs.length) return toast('No stems found for PostScript hints.', 'info', 2500);
  editLayer('Autohint', (L2) => { L2.hints = (L2.hints || []).filter((h) => h.tt || h.raw).concat(hs); });
  { const ng = hs.filter((h) => h.ghost).length; toast((hs.length - ng) + ' PostScript stem hints' + (ng ? ' and ' + ng + ' ghost hint(s)' : '') + ' added.', 'ok', 2000); }
}
// Autohint für mehrere Glyphen (Auswahl der Schriftübersicht), aktueller Master
const targets = () => (curTab().type === 'font' ? [...app.fontSel] : activeGlyphName() ? [activeGlyphName()] : []).filter((n) => app.font.glyph(n));
function psAutohintMany() {
  const names = targets(); let n = 0, h = 0;
  editFont('Autohint', (f) => { for (const nm of names) { const L = f.layer(nm, app.master); if (!L || !L.paths.length) continue; const hs = psHintsFor(L); if (!hs.length) continue; L.hints = (L.hints || []).filter((x) => x.tt || x.raw).concat(hs); n++; h += hs.length; } });
  toast(h + ' PostScript stem hints added in ' + n + ' glyph(s).', 'ok', 2200);
}
function psHintsFor(L) {
  const cmds = [];
  for (const P of L.paths) { if (!P.closed || !P.pts.length) continue; const n = P.pts.length; cmds.push({ type: 'M', x: P.pts[0].a[0], y: P.pts[0].a[1] });
    for (let i = 1; i <= n; i++) { const A = P.pts[i - 1], B = P.pts[i % n]; const line = A.r[0] === A.a[0] && A.r[1] === A.a[1] && B.l[0] === B.a[0] && B.l[1] === B.a[1];
      cmds.push(line ? { type: 'L', x: B.a[0], y: B.a[1] } : { type: 'C', x1: A.r[0], y1: A.r[1], x2: B.l[0], y2: B.l[1], x: B.a[0], y: B.a[1] }); } cmds.push({ type: 'Z' }); }
  const upm = +app.font.project.unitsPerEm || 1000; const pj = app.font.project; const m = (pj.masters || []).find((x) => x.name === app.master) || {}; const mv = (k) => +(m[k] ?? pj[k]);
  const ov = Math.abs(+(m.overshoot ?? pj.overshoot ?? 12)) || 12; const zones = [[-ov, 0]]; for (const k of ['xHeight', 'capHeight', 'ascender']) if (mv(k) > 0) zones.push([mv(k), mv(k) + ov]); if (mv('descender') < 0) zones.push([mv('descender') - ov, mv('descender')]);
  const st = findStems(cmds, upm * 0.35, true, zones); /* Handbuch: Autohint nutzt die Zonen und setzt Ghost Hints */
  const near = (c, v, other) => { let best = null, bd = 1.5; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { const d = Math.abs(q.a[c] - v); if (d <= bd && (best == null || d < bd || Math.abs(q.a[1 - c] - other) < Math.abs(best.o - other))) { bd = d; best = { r: [ci, i], o: q.a[1 - c] }; } })); return best; };
  const hs = [];
  for (const [k, horiz] of [['h', true], ['v', false]]) for (const s of st[k] || []) { const c = horiz ? 1 : 0; if (horiz && (s.hi - s.lo === -20 || s.lo - s.hi === 21)) { const top = s.hi - s.lo === -20; const g = near(1, top ? s.lo : s.hi, 0); if (g) hs.push({ h: true, o: g.r, ghost: top ? 'top' : 'bottom' }); continue; } const a = near(c, s.lo, 0); if (!a) continue; const b = near(c, s.hi, a.o); if (!b) continue; hs.push({ h: horiz, o: a.r, t: b.r }); }
  return hs;
}
const SEP = { space: ' ', line: '\n', comma: ', ', slash: '' };
function copyNames(kind) {
  const names = app.fontSel && app.fontSel.size && !activeGlyphName() ? [...app.fontSel] : activeGlyphName() ? [activeGlyphName()] : [];
  const t = kind === 'python' ? '[' + names.map((n) => '"' + n + '"').join(', ') + ']' : kind === 'slash' ? names.map((n) => '/' + n).join('') : names.join(SEP[kind]);
  try { navigator.clipboard.writeText(t); } catch (e) { /* ohne Zwischenablage-Recht */ } window.__ffLastCopy = t; toast('Copied: ' + (t.length > 40 ? t.slice(0, 40) + '…' : t), 'ok', 1500);
}
const COPY = { sub: 'Copy Glyph Names', items: [['space', 'Space Separated'], ['lines', 'One per Line'], ['comma', 'Comma Separated'], ['slash', 'Slashed'], ['python', 'Python List'], ['unicodes', 'Unicodes']].map(([k, l]) => ({ label: l, run: () => copyNamesHere(k) })) };
/* gleiche Formate wie in der Übersicht (ovextras.js), für die aktive Glyphe bzw. die Auswahl */
async function copyNamesHere(k) { const { copyNamesAs } = await import('./ovextras.js'); if (activeGlyphName() && !(app.fontSel && app.fontSel.size)) { const keep = new Set(app.fontSel || []); app.fontSel = new Set([activeGlyphName()]); try { copyNamesAs(k); } finally { app.fontSel = keep; } } else copyNamesAs(k); }

// Reihenfolge wie Glyphs; was es bei Glyphs dort nicht gibt, kommt ans Ende der passenden Gruppe
const G1 = ['addCorner', 'openCorner', 'sharpenCorner', 'lockPath', 'reverseSelected', 'focusPath', 'compFromSel'];
const G2 = ['setStart', 'reverse'];
const G3 = ['addComponent', 'addAnchor', 'addHHint', 'addVHint', 'addGuide', 'psAutohint'];
const DROP = new Set(['cut', 'copy', 'paste', 'duplicate', 'delete', 'showInFontView', 'copyNames', 'selectAll']);
const NODEISH = new Set(['toggleSmooth', 'superSmooth', 'connectNodes', 'closePaths', 'reconnectNodes', 'closePathSmooth', 'unlockPaths', 'clearFocus', 'addPenPoint', 'removePenPoint']);
const BG_DROP = /^(addAnchor|addComponent|addComponentAll|addGhostHint|addComponentAllMasters|addHHint|addVHint|psAutohint|addCorner|addCap|addBrush|addSegment|ttAutohint|lockGlyph|toggleExport)$/;
function glyphsOrder(d, ids) {
  if (d.items || d.where !== 'edit' || app.tool === 'ttinstr' || (app.sel.size && [...app.sel].every((k) => k[0] === 'g'))) return ids; /* TT-Instructor hat ein eigenes Menü (ttinstrtool.js) */
  if (app.sel.size && [...app.sel].every((k) => k[0] === 'a')) { d.tail = ['showInFontView', COPY]; const lk = activeLayer() && activeLayer().paths.some((P) => P.locked); return lk && !ids.includes('unlockPaths') ? ids.concat(['-', 'unlockPaths']) : ids; } /* nur Anker: eigenes Anker-Menü (anchoredit.js) */
  const known = new Set([...G1, ...G2, ...G3]); const rest = ids.filter((x) => typeof x !== 'string' || (x !== '-' && !known.has(x) && !DROP.has(x)));
  const g2x = rest.filter((x) => typeof x === 'string' && NODEISH.has(x)), g3x = rest.filter((x) => !(typeof x === 'string' && NODEISH.has(x)));
  const nodes = app.sel.size > 0; const onlyComps = nodes && [...app.sel].every((k) => k[0] !== 'n' && k[0] !== 'h'); /* Komponente gewählt: kein Reverse Contours */ const L = activeLayer(); const any = L && L.paths.some((P) => P.locked);
  const sn = selNodes(); const one = sn.length === 1 && L && L.paths[sn[0][0]] && L.paths[sn[0][0]].closed;
  /* Handbuch: „Make Node First“ im Punkt-Menü (ein Punkt eines geschlossenen Pfads) */
  const g2 = onlyComps ? [] : nodes ? G2.flatMap((x) => (x === 'setStart' ? (one ? [{ label: 'Make Node First', run: () => runCmd('setStart') }] : []) : [x])) : [{ label: 'Reverse All Contours', run: () => runCmd('reverse') }];
  /* Handbuch: Rechtsklick auf einen Punkt eines gesperrten Pfads → „Unlock Path“ (nur dieser Pfad) */
  const lockedAt = (() => { const p = ctxPoint(); if (!p || !L) return -1; const s0 = (curTab().view && curTab().view.s) || 1; let best = -1, bd = 8 / s0; L.paths.forEach((P, ci) => { if (!P.locked) return; for (const q of P.pts) { const dd = Math.hypot(q.a[0] - p[0], q.a[1] - p[1]); if (dd <= bd) { bd = dd; best = ci; } } }); return best; })();
  const unl = lockedAt >= 0 ? [{ label: 'Unlock Path', run: () => editLayer('Unlock Path', (L2) => { if (L2.paths[lockedAt]) delete L2.paths[lockedAt].locked; }) }] : any && !g2x.includes('unlockPaths') ? ['unlockPaths'] : [];
  /* Handbuch: Add Pen Point an beliebiger Stelle eines Strich-Pfads; Expand Outline (Alt: alle Master) */
  const h = d.hit; const hp = h && L && (h.type === 'seg' || h.type === 'node') && L.paths[h.ci]; const stroked = hp && hasStroke(hp);
  const pen = stroked && h.type === 'seg' ? [{ label: 'Add Pen Point', run: () => addPenAt(h.ci, h.i, h.t) }] : [];
  const selStroked = L && (sn.length ? [...new Set(sn.map(([ci]) => ci))] : []).some((ci) => L.paths[ci] && hasStroke(L.paths[ci]));
  const exp = selStroked || stroked ? [{ label: 'Expand Outline', run: () => runCmd('expandOutline') }] : [];
  const extras = nodes ? g3x : []; const tailX = nodes ? [] : g3x; /* leere Fläche: eigene Einträge ans Ende (Handbuch-Liste zuerst) */
  const out = [...(nodes ? G1 : []), ...unl, '-', ...g2, ...(pen.length ? g2x.filter((x) => x !== 'addPenPoint') : g2x), ...pen, ...exp, '-', ...G3, ...extras];
  d.tail = [...(tailX.length ? [...tailX, '-'] : []), 'showInFontView', COPY];
  return out;
}
function addPenAt(ci, i, t) { /* FT3-088: frei platzierter Pen Point – der Pfad bekommt keinen neuen Knoten */ editLayer('Add Pen Point', (L) => { const P = L.paths[ci]; if (!P) return; const at = P.attr || {}; const list = Array.isArray(at.penPoints) ? at.penPoints.slice() : []; list.push({ s: i, t: Math.round(t * 1000) / 1000, width: +at.strokeWidth || 0 }); P.attr = { ...at, penPoints: list }; app.sel.clear(); app.sel.add('pp:' + ci + ':' + (list.length - 1)); }); }
export function registerCtxMenu() {
  const E = () => !!activeGlyphName(); const N = () => E() && selNodes().length > 0;
  cmd('reverseSelected', 'Path', 'Reverse Selected Contours', '', reverseSelected, { enabled: N, hideDisabled: true, syn: 'reverse direction selected' });
  cmd('psAutohintGlyphs', 'Path', 'Autohint Selected Glyphs', '', psAutohintMany, { enabled: () => targets().length > 0, syn: 'postscript hints stems automatic several glyphs alle' });
  cmd('psAutohint', 'Path', 'Autohint', '', psAutohint, { enabled: E, syn: 'postscript hints stems automatic' });
  setTimeout(() => { const k = hooks.ctx.indexOf(fitMenu); if (k >= 0) hooks.ctx.splice(k, 0, glyphsOrder); else hooks.ctx.push(glyphsOrder); }, 1);
  setTimeout(guideCtx, 0);
  /* E258: „Show Glyph in Font View“ nur einmal (Schluss-Teil und Liste können ihn beide bringen) */
  setTimeout(() => hooks.ctx.push((d, ids) => { if (!d.tail || !d.tail.includes('showInFontView')) return ids; return ids.filter((x) => x !== 'showInFontView' && !(x && x.label === 'Show Glyph in Font View')); }), 30);
  /* FT3-182: im Hintergrund nur, was dort Sinn hat – keine Anker/Komponenten/Hints, kein Export-Schalter und keine Glyphenfarbe */
  setTimeout(() => hooks.ctx.push((d, ids) => { if (d.items || d.where !== 'edit' || !app.bgEdit) return ids; d.noGlyph = true;
    const out = []; for (const x of ids) { if (typeof x === 'string' && BG_DROP.test(x)) continue; if (x === '-' && (!out.length || out[out.length - 1] === '-')) continue; out.push(x); } while (out[out.length - 1] === '-') out.pop(); return out; }), 40);
  /* FT3-185: Untermenüs bleiben im Fenster (nach oben bzw. nach links ausweichen) */
  document.addEventListener('mouseover', (e) => { const mi = e.target.closest && e.target.closest('.mi.sub'); if (!mi) return; const sp = mi.querySelector(':scope > .subPop'); if (!sp) return;
    sp.style.top = ''; sp.style.left = ''; sp.style.right = ''; requestAnimationFrame(() => { const r = sp.getBoundingClientRect(); if (!r.height) return; const over = r.bottom - (window.innerHeight - 6); if (over > 0) sp.style.top = (-5 - Math.min(over, r.top - 6)) + 'px';
      if (r.right > window.innerWidth - 6) { sp.style.left = 'auto'; sp.style.right = 'calc(100% - 4px)'; } }); });
  window.__ffCtx = { glyphsOrder };
}

/* Rechtsklick auf Hilfslinien wie Glyphs: eine gesperrte lokale Linie bekommt „Unlock Guide“ (E206),
   eine globale Linie wird gewählt, damit „Make Guide Global / Local“ usw. gleich im Menü stehen (E209) */
let lockedCtx = -1;
const gDist = (g, p) => { const a = (+g.angle || 0) * Math.PI / 180; return Math.abs(-(p[0] - g.x) * Math.sin(a) + (p[1] - g.y) * Math.cos(a)); };
function guideCtx() {
  const cv = evApi.canvas && evApi.canvas(); if (!cv) return;
  cv.addEventListener('contextmenu', (e) => { lockedCtx = -1; if (exSel.kind === 'mg') { exSel.kind = null; exSel.k = null; } /* Rechtsklick anderswo hebt die Wahl der globalen Linie auf */ const L = activeLayer(); if (!L || app.settings.showGuides === false) return;
    const p = evApi.local(e); const it = evApi.activeItem(); if (!p || !it) return; const tol = 6 / ((curTab().view && curTab().view.s) || 1);
    if (evApi.hitAt(e)) return; /* Punkt, Anker, Komponente, entsperrte Linie gehen vor */
    const lk = (L.guides || []).findIndex((g) => g.locked && gDist(g, p) < tol); if (lk >= 0) { lockedCtx = lk; return; }
    const mg = (app.font.project.masterGuides || {})[app.master] || []; const gk = mg.findIndex((g) => guideShown(g) && gDist(g, p) < tol);
    if (gk >= 0) { app.sel.clear(); exSel.kind = 'mg'; exSel.k = gk; } }, true);
  hooks.ctx.push((d, ids) => { if (d.where !== 'edit' || d.items || lockedCtx < 0 || ids.some((x) => x && x.label === 'Unlock Guide')) return ids; const k = lockedCtx; /* HS3-219: nicht doppelt */
    return [{ label: 'Unlock Guide', run: () => editLayer('Unlock Guide', (L2) => { if (L2.guides && L2.guides[k]) delete L2.guides[k].locked; }) }, '-', ...ids]; });
}
