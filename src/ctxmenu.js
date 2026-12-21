// Ductus – Kontextmenü der Edit-Ansicht in der Reihenfolge von Glyphs (Rechtsklick mit gewähltem Punkt):
// Add Corner Component · Open Corner · Sharpen Corner · Lock Path · Reverse Selected Contours · Component from Selection |
// Make Node First · Reverse Contour | Add Component · Add Anchor · Add Horizontal/Vertical Hint · Add Guide · Autohint |
// Export · Locked | Set Glyph Color | Show Glyph in Font View · Copy Glyph Names ›. Eigenes (Super Smooth, Flip, Ghost …) je am Gruppenende.
import { app, activeLayer, activeGlyphName, editLayer, editFont, cmd, cmdById, hooks, toast, changed } from './app.js';
import { selNodes } from './main.js';
import { reverseContour } from '../engine/pathops.js';
import { findStems } from '../engine/pshint.js';
import { fitMenu } from './nodeview.js';

const selPaths = () => [...new Set(selNodes().map(([ci]) => ci))];
const glyphOf = () => { const n = activeGlyphName(); return n && app.font.glyph(n); };

function lockPath() {
  const cis = selPaths(); if (!cis.length) return; editLayer('Lock Path', (L) => { for (const ci of cis) if (L.paths[ci]) L.paths[ci].locked = true; });
  app.sel.clear(); changed('sel'); toast('Locked paths cannot be selected. Right-click › Unlock All Paths unlocks them.', 'info', 3000);
}
function unlockPaths() { editLayer('Unlock Paths', (L) => { for (const P of L.paths) delete P.locked; }); }
function reverseSelected() { const cis = selPaths(); if (!cis.length) return; editLayer('Reverse Selected Contours', (L) => { for (const ci of cis) if (L.paths[ci]) L.paths[ci] = reverseContour(L.paths[ci]); }); }
function toggleLock() { const g = glyphOf(); if (!g) return; const on = !(g.extra && g.extra.locked); editFont(on ? 'Lock Glyph' : 'Unlock Glyph', (f) => { const h = f.glyph(g.name); if (!h) return; if (on) h.extra = { ...(h.extra || {}), locked: true }; else if (h.extra) { delete h.extra.locked; if (!Object.keys(h.extra).length) delete h.extra; } }); }
// PostScript-Autohint für die Glyphe: Stämme wie beim Export suchen und als Hints an die Punkte hängen (Start fürs Bearbeiten)
function psAutohint() {
  const L = activeLayer(); if (!L) return; const cmds = [];
  for (const P of L.paths) { if (!P.closed || !P.pts.length) continue; const n = P.pts.length; cmds.push({ type: 'M', x: P.pts[0].a[0], y: P.pts[0].a[1] });
    for (let i = 1; i <= n; i++) { const A = P.pts[i - 1], B = P.pts[i % n]; const line = A.r[0] === A.a[0] && A.r[1] === A.a[1] && B.l[0] === B.a[0] && B.l[1] === B.a[1];
      cmds.push(line ? { type: 'L', x: B.a[0], y: B.a[1] } : { type: 'C', x1: A.r[0], y1: A.r[1], x2: B.l[0], y2: B.l[1], x: B.a[0], y: B.a[1] }); } cmds.push({ type: 'Z' }); }
  const upm = +app.font.project.unitsPerEm || 1000; const st = findStems(cmds, upm * 0.35, true);
  const near = (c, v, other) => { let best = null, bd = 1.5; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { const d = Math.abs(q.a[c] - v); if (d <= bd && (best == null || d < bd || Math.abs(q.a[1 - c] - other) < Math.abs(best.o - other))) { bd = d; best = { r: [ci, i], o: q.a[1 - c] }; } })); return best; };
  const hs = [];
  for (const [k, horiz] of [['h', true], ['v', false]]) for (const s of st[k] || []) { const c = horiz ? 1 : 0; const a = near(c, s.lo, 0); if (!a) continue; const b = near(c, s.hi, a.o); if (!b) continue; hs.push({ h: horiz, o: a.r, t: b.r }); }
  if (!hs.length) return toast('No stems found for PostScript hints.', 'info', 2500);
  editLayer('Autohint', (L2) => { L2.hints = (L2.hints || []).filter((h) => h.tt || h.ghost || h.raw).concat(hs); });
  toast(hs.length + ' PostScript stem hints added.', 'ok', 2000);
}
const SEP = { space: ' ', line: '\n', comma: ', ', slash: '' };
function copyNames(kind) {
  const names = app.fontSel && app.fontSel.size && !activeGlyphName() ? [...app.fontSel] : activeGlyphName() ? [activeGlyphName()] : [];
  const t = kind === 'python' ? '[' + names.map((n) => '"' + n + '"').join(', ') + ']' : kind === 'slash' ? names.map((n) => '/' + n).join('') : names.join(SEP[kind]);
  try { navigator.clipboard.writeText(t); } catch (e) { /* ohne Zwischenablage-Recht */ } window.__ffLastCopy = t; toast('Copied: ' + (t.length > 40 ? t.slice(0, 40) + '…' : t), 'ok', 1500);
}
const COPY = { sub: 'Copy Glyph Names', items: [['space', 'Space Separated'], ['line', 'One per Line'], ['comma', 'Comma Separated'], ['slash', 'Slash Separated'], ['python', 'Python List']].map(([k, l]) => ({ label: l, run: () => copyNames(k) })) };

// Reihenfolge wie Glyphs; was es bei Glyphs dort nicht gibt, kommt ans Ende der passenden Gruppe
const G1 = ['addCorner', 'openCorner', 'sharpenCorner', 'lockPath', 'reverseSelected', 'compFromSel'];
const G2 = ['setStart', 'reverse'];
const G3 = ['addComponent', 'addAnchor', 'addHHint', 'addVHint', 'addGuide', 'psAutohint'];
const DROP = new Set(['cut', 'copy', 'paste', 'duplicate', 'delete', 'showInFontView', 'copyNames', 'selectAll']);
const NODEISH = new Set(['toggleSmooth', 'superSmooth', 'connectNodes', 'closePaths', 'reconnectNodes', 'closePathSmooth', 'unlockPaths']);
function glyphsOrder(d, ids) {
  if (d.items || d.where !== 'edit' || (app.sel.size && [...app.sel].every((k) => k[0] === 'g'))) return ids;
  const known = new Set([...G1, ...G2, ...G3]); const rest = ids.filter((x) => typeof x !== 'string' || (x !== '-' && !known.has(x) && !DROP.has(x)));
  const g2x = rest.filter((x) => typeof x === 'string' && NODEISH.has(x)), g3x = rest.filter((x) => !(typeof x === 'string' && NODEISH.has(x)));
  const nodes = app.sel.size > 0; const any = activeLayer() && activeLayer().paths.some((P) => P.locked);
  const out = [...(nodes ? G1 : []), '-', ...(nodes ? G2 : []), ...g2x, ...(any && !g2x.includes('unlockPaths') ? ['unlockPaths'] : []), '-', ...G3, ...g3x];
  d.tail = ['showInFontView', COPY];
  return out;
}
export function registerCtxMenu() {
  const E = () => !!activeGlyphName(); const N = () => E() && selNodes().length > 0;
  cmd('lockPath', 'Path', 'Lock Path', '', lockPath, { enabled: N, hideDisabled: true, syn: 'lock path freeze protect' });
  cmd('unlockPaths', 'Path', 'Unlock All Paths', '', unlockPaths, { enabled: () => !!(activeLayer() && activeLayer().paths.some((P) => P.locked)), hideDisabled: true });
  cmd('reverseSelected', 'Path', 'Reverse Selected Contours', '', reverseSelected, { enabled: N, hideDisabled: true, syn: 'reverse direction selected' });
  cmd('psAutohint', 'Path', 'Autohint', '', psAutohint, { enabled: E, syn: 'postscript hints stems automatic' });
  cmd('toggleGlyphLock', 'Glyph', 'Locked', '', toggleLock, { enabled: () => !!glyphOf(), checked: () => { const g = glyphOf(); return !!(g && g.extra && g.extra.locked); }, syn: 'lock glyph protect' });
  setTimeout(() => { const k = hooks.ctx.indexOf(fitMenu); if (k >= 0) hooks.ctx.splice(k, 0, glyphsOrder); else hooks.ctx.push(glyphsOrder); }, 1);
  window.__ffCtx = { glyphsOrder };
}
