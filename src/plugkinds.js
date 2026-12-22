// Ductus – weitere Erweiterungsarten nach dem Handbuch (Kapitel „Extending Glyphs“):
// Reporter (View › Show …: Zusatzzeichnung in der Edit-Ansicht), Werkzeug (SelectTool, am Ende der Werkzeugleiste),
// Palette (eigener Abschnitt in der Palette) und Dateiformat (File › Export …/Import …).
// Die Erweiterung ist Python (GlyphsApp.plugins); Zeichenbefehle kommen als Liste zurück und werden hier gezeichnet.
import { app, hooks, toast, saveSettings, onChange, changed, activeGlyphName, curTab } from './app.js';
import { runPython } from './macro.js';
import { evHooks } from './editview.js';
import { EXTRA_TOOLS, toolHooks } from './tools.js';
import { addPluginTool, removePluginTools, MENU_SPEC } from './main.js';
import { download } from './io.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const KINDS = ['ReporterPlugin', 'SelectTool', 'PalettePlugin', 'FileFormatPlugin'];

// ---------- Python-Aufrufe nacheinander ----------
let queue = Promise.resolve();
function call(f, c, body, { label, apply = true, data } = {}) {
  const run = async () => {
    const code = 'import GlyphsApp.plugins as _PL\nimport GlyphsApp as _GA\nimport json as _json\n_PL._REGISTRY.clear()\n' + f.code + '\n_p = _PL._instance(' + JSON.stringify(c.cls) + ')\n_p.settings()\n_p.start()\n' +
      '_D = _json.loads(' + JSON.stringify(JSON.stringify(data || {})) + ')\n' +
      'def _cap(fn, *a):\n    del _GA._DRAW[:]\n    try:\n        fn(*a)\n    except NotImplementedError:\n        pass\n    return list(_GA._DRAW)\n' +
      'def _lay(n):\n    g = Glyphs.font.glyphs[n]\n    return g.layers[Glyphs.font.selectedFontMaster.id] if g else None\n_OUT = None\n' + body + '\n';
    let out = null;
    const r = await runPython(code, { label: label || c.menuName, filename: f.name, after: (py, glb) => { const o = glb.get('_OUT'); out = o == null ? null : typeof o === 'string' ? o : (o.toJs ? o.toJs() : o); } });
    if (r.error) { lastErr = r.error; console.warn(c.menuName + ': ' + r.error); }
    void apply; return { ...r, out };
  };
  const p = queue.then(run, run); queue = p.catch(() => {}); return p;
}
let lastErr = '';
export const lastPluginError = () => lastErr;

// ---------- Zeichnen ----------
function drawOps(ctx, list, T, scale) {
  for (const d of list || []) {
    if (d.t === 'text') { const q = T([d.x, d.y]); ctx.fillStyle = d.c; ctx.font = Math.max(6, d.size) + 'px system-ui, sans-serif'; ctx.textAlign = /center/.test(d.align) ? 'center' : /right/.test(d.align) ? 'right' : 'left'; ctx.textBaseline = /^top/.test(d.align) ? 'top' : /^center|^middle/.test(d.align) ? 'middle' : 'alphabetic'; ctx.fillText(d.s, q[0], q[1]); continue; }
    ctx.beginPath();
    for (const o of d.ops) {
      if (o[0] === 'M') { const q = T([o[1], o[2]]); ctx.moveTo(q[0], q[1]); } else if (o[0] === 'L') { const q = T([o[1], o[2]]); ctx.lineTo(q[0], q[1]); }
      else if (o[0] === 'C') { const a = T([o[1], o[2]]), b = T([o[3], o[4]]), e = T([o[5], o[6]]); ctx.bezierCurveTo(a[0], a[1], b[0], b[1], e[0], e[1]); } else if (o[0] === 'Z') ctx.closePath();
      else if (o[0] === 'O') { const a = T([o[1], o[2]]), b = T([o[1] + o[3], o[2] + o[4]]); const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; ctx.moveTo(cx + Math.abs(b[0] - a[0]) / 2, cy); ctx.ellipse(cx, cy, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, Math.PI * 2); }
    }
    if (d.t === 'fill') { ctx.fillStyle = d.c; ctx.fill('nonzero'); } else { ctx.strokeStyle = d.c; ctx.lineWidth = Math.max(0.5, (d.w || 1) * scale); ctx.stroke(); } /* Linienbreite in Font-Einheiten wie in Glyphs */
  }
}
const scaleNow = () => { const t = curTab(); return (t && t.view && t.view.s) || 1; };

// ---------- Reporter ----------
const reporters = new Map(); // id → { f, c, res: {fg, bg, in:{name:[bg,fg]}}, sig }
const repOn = (id) => (app.settings.reporters || []).includes(id);
function visibleNames() { const t = curTab(); if (!t || t.type !== 'edit') return []; const act = activeGlyphName(); return [...new Set((t.text || []).filter((n) => n && n !== '\n' && n !== act && app.font.glyph(n)))].slice(0, 60); }
function sigOf() { const act = activeGlyphName(); if (!act || !app.font) return ''; const L = app.font.layer(act, app.master); return act + '|' + app.master + '|' + Math.round(scaleNow() * 1000) + '|' + app.font.rev + '|' + JSON.stringify(L && [L.paths, L.components, L.anchors, L.width]) + '|' + visibleNames().join(','); }
let repTimer = 0;
function scheduleReporters() { clearTimeout(repTimer); repTimer = setTimeout(refreshReporters, 120); }
async function refreshReporters() {
  const t = curTab(); if (!t || t.type !== 'edit') return; const sig = sigOf(); if (!sig) return;
  for (const [id, R] of reporters) {
    if (!repOn(id) || R.sig === sig || R.busy) continue; R.busy = true; R.sig = sig;
    const body = '_PL._SCALE[0] = ' + scaleNow() + '\n_L = _lay(_D["act"])\n_o = {"fg": [], "bg": [], "in": {}}\nif _L is not None:\n    _o["bg"] = _cap(_p.background, _L)\n    _o["fg"] = _cap(_p.foreground, _L)\nfor _n in _D["others"]:\n    _X = _lay(_n)\n    if _X is not None:\n        _o["in"][_n] = [_cap(_p.inactiveLayerBackground, _X), _cap(_p.inactiveLayerForeground, _X)]\n_OUT = _json.dumps(_o)';
    try { const r = await call(R.f, R.c, body, { label: R.c.menuName, data: { act: activeGlyphName(), others: visibleNames() } }); if (r.out) R.res = JSON.parse(r.out); } catch (e) { console.warn(e); } finally { R.busy = false; }
    changed('view');
  }
  if (sigOf() !== sig) scheduleReporters();
}
function toggleReporter(id) { const s = new Set(app.settings.reporters || []); if (s.has(id)) s.delete(id); else s.add(id); app.settings.reporters = [...s]; saveSettings(); const R = reporters.get(id); if (R) R.sig = ''; scheduleReporters(); changed('view'); }

// ---------- Werkzeuge ----------
const tools = new Map(); // toolId → { f, c, res }
const TOOL_ICON = '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M5 3 L5 15 L8.2 12 L10.6 17 L12.4 16.2 L10 11.3 L14.5 11 Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="15.5" cy="4.5" r="2" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
function toolCall(T, fn, p) {
  const body = '_PL._SCALE[0] = ' + scaleNow() + '\n_L = _lay(_D["act"])\nif _L is not None:\n    _p.' + fn + '(_L, _D["x"], _D["y"])\n    _OUT = _json.dumps({"fg": _cap(_p.foreground, _L), "bg": _cap(_p.background, _L)})';
  return call(T.f, T.c, body, { label: T.c.menuName, data: { act: activeGlyphName(), x: p[0], y: p[1] } }).then((r) => { if (r.out) T.res = JSON.parse(r.out); if (r.error) toast(T.c.menuName + ': ' + r.error.split('\n').pop(), 'err', 5000); changed('view'); });
}
function makeToolHooks(id) {
  let dragBusy = false, pending = null;
  const T = () => tools.get(id);
  return {
    down: (e, p) => { const t = T(); if (t) toolCall(t, 'mouseDown', p); return true; },
    move: (e, p) => { const t = T(); if (!t) return false; if (dragBusy) { pending = p; return false; } dragBusy = true; toolCall(t, 'mouseDragged', p).finally(() => { dragBusy = false; if (pending) { const q = pending; pending = null; toolHooks[id].move(e, q); } }); return false; },
    up: (e, p) => { const t = T(); if (t) toolCall(t, 'mouseUp', p); return true; },
    draw: (ctx, Tf, scale) => { const t = T(); if (t && t.res) drawOps(ctx, t.res.fg, Tf, scale); },
  };
}

// ---------- Paletten ----------
const palettes = new Map(); // id → { f, c, text, buttons, sig }
let palTimer = 0;
function schedulePalettes() { clearTimeout(palTimer); palTimer = setTimeout(refreshPalettes, 150); }
async function refreshPalettes(force) {
  const act = activeGlyphName(); const sig = sigOf() + '|' + [...(app.fontSel || [])].join(',');
  for (const [id, P] of palettes) {
    if (!force && (P.sig === sig || P.busy)) continue; P.busy = true; P.sig = sig;
    const body = '_L = _lay(_D["act"]) if _D["act"] else (Glyphs.font.selectedLayers[0] if Glyphs.font.selectedLayers else None)\n_t = _p.update(_L)\n_OUT = _json.dumps({"text": "" if _t is None else str(_t), "buttons": [list(b) for b in (_p.buttons or [])], "title": str(getattr(_p, "name", None) or _p.menuName or "")})';
    try { const r = await call(P.f, P.c, body, { label: P.c.menuName, data: { act: act || null } }); if (r.out) Object.assign(P, JSON.parse(r.out)); else if (r.error) P.text = r.error.split('\n').pop(); } catch (e) { console.warn(e); } finally { P.busy = false; }
    changed('view'); window.dispatchEvent(new Event('ff-palettes'));
  }
}
function paletteHtml(pal) {
  let html = '';
  for (const [id, P] of palettes) {
    const btns = (P.buttons || []).map(([k, l]) => '<button class="pbtn" data-plpal="' + esc(id) + '" data-plkey="' + esc(k) + '">' + esc(l || k) + '</button>').join('');
    html += pal('plug_' + id.replace(/[^A-Za-z0-9_]/g, '_'), esc(P.title || P.c.menuName), '<div class="plPal" data-plid="' + esc(id) + '">' + (P.text ? '<div class="plText">' + esc(P.text) + '</div>' : '<div class="hint">' + (P.busy || P.sig == null ? 'Loading…' : 'Nothing to show.') + '</div>') + (btns ? '<div class="plBtns">' + btns + '</div>' : '') + '</div>');
  }
  return html;
}
async function paletteButton(id, key) {
  const P = palettes.get(id); if (!P) return;
  const r = await call(P.f, P.c, '_L = _lay(_D["act"]) if _D["act"] else None\n_p.buttonClicked(_D["key"], _L)', { label: P.c.menuName, data: { act: activeGlyphName() || null, key } });
  if (r.error) toast(P.c.menuName + ': ' + r.error.split('\n').pop(), 'err', 5000);
  refreshPalettes(true);
}

// ---------- Dateiformate ----------
async function exportFormat(f, c) {
  const body = '_r = _p.export(Glyphs.font)\nimport base64 as _b64\nif isinstance(_r, (bytes, bytearray)):\n    _OUT = _json.dumps({"b64": _b64.b64encode(bytes(_r)).decode("ascii")})\nelif _r is not None:\n    _OUT = _json.dumps({"text": str(_r)})';
  const r = await call(f, c, body, { label: 'Export ' + c.menuName });
  if (r.error) { toast('Export ' + c.menuName + ': ' + r.error.split('\n').pop(), 'err', 6000); return null; }
  if (!r.out) { toast('Export ' + c.menuName + ': the plugin returned nothing.', 'warn'); return null; }
  const o = JSON.parse(r.out); const ext = String(c.ext || 'txt').replace(/^\./, ''); const name = (app.font.project.familyName || 'Untitled').replace(/[\\/:*?"<>|]/g, '_') + '.' + ext;
  const data = o.b64 != null ? Uint8Array.from(atob(o.b64), (ch) => ch.charCodeAt(0)) : new TextEncoder().encode(o.text);
  download(name, data); toast(name + ' exported.', 'ok'); return { name, data };
}
async function importFormat(f, c, file) {
  if (!file) file = await new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.' + String(c.ext || '').replace(/^\./, ''); i.onchange = () => res(i.files[0] || null); i.click(); });
  if (!file) return; const text = await file.text();
  const r = await call(f, c, '_p.read(_D["data"], Glyphs.font)', { label: 'Import ' + c.menuName, data: { data: text, name: file.name } });
  if (r.error) toast('Import ' + c.menuName + ': ' + r.error.split('\n').pop(), 'err', 6000); else toast(file.name + ' imported' + (r.changes && r.changes.glyphs ? ' (' + r.changes.glyphs + ' glyph' + (r.changes.glyphs === 1 ? '' : 's') + ')' : '') + '.', 'ok');
}

// ---------- Anmelden (aus userscripts.reloadScripts) ----------
export function resetKinds() {
  reporters.clear(); palettes.clear();
  const ids = [...tools.keys()]; tools.clear(); for (const id of ids) { delete toolHooks[id]; EXTRA_TOOLS.delete(id); }
  if (ids.length) removePluginTools((x) => ids.includes(x));
}
// reg(id, menu, label, run, keys, tip, opts) aus userscripts.js; liefert die Menü-Ids zum Einhängen
export function registerKind(f, c, reg) {
  const id = f.name + ':' + c.cls; const out = { View: [], File: [], Tool: [] };
  if (c.base === 'ReporterPlugin') { reporters.set(id, { f, c, res: null, sig: '' }); out.View.push(reg('rep:' + id, 'View', 'Show ' + c.menuName, () => toggleReporter(id), c.keys || '', '', { checked: () => repOn(id) })); scheduleReporters(); }
  else if (c.base === 'SelectTool') { const tid = 'plugtool_' + id.replace(/[^A-Za-z0-9]/g, '_'); tools.set(tid, { f, c, res: null }); EXTRA_TOOLS.add(tid); toolHooks[tid] = makeToolHooks(tid);
    addPluginTool({ id: tid, label: c.menuName + ' (plugin)', key: c.keys || '' }, TOOL_ICON); }
  else if (c.base === 'PalettePlugin') { palettes.set(id, { f, c, text: '', buttons: [], title: c.menuName, sig: null }); schedulePalettes(); }
  else if (c.base === 'FileFormatPlugin') { out.File.push(reg('fmtx:' + id, 'File', 'Export ' + c.menuName + '…', () => exportFormat(f, c))); if (c.read) out.File.push(reg('fmti:' + id, 'File', 'Import ' + c.menuName + '…', () => importFormat(f, c))); }
  return out;
}
export function initPluginKinds() {
  hooks.palettes = hooks.palettes || []; hooks.palettes.push(paletteHtml);
  evHooks.activeUnder.push((ctx, it, T, L) => { const s = scaleNow(); for (const [id, R] of reporters) if (repOn(id) && R.res) drawOps(ctx, R.res.bg, T, s); });
  evHooks.activeOver.push((ctx, it, T, L) => { const s = scaleNow(); for (const [id, R] of reporters) if (repOn(id) && R.res) drawOps(ctx, R.res.fg, T, s); const t = tools.get(app.tool); if (t && t.res) drawOps(ctx, t.res.bg, T, s); });
  evHooks.over.push((ctx, o) => { if (o.preview) return; const s = o.v.s; for (const [id, R] of reporters) { if (!repOn(id) || !R.res || !R.res.in) continue;
    for (const it of o.items) { if (it === o.act || !R.res.in[it.name]) continue; const T = (q) => [o.v.ox + (q[0] + it.x) * s, o.v.oy - (q[1] + it.y) * s]; drawOps(ctx, R.res.in[it.name][0], T, s); drawOps(ctx, R.res.in[it.name][1], T, s); } } });
  onChange(() => { if (reporters.size && [...reporters.keys()].some(repOn)) scheduleReporters(); if (palettes.size) schedulePalettes(); });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-plpal]'); if (b) paletteButton(b.dataset.plpal, b.dataset.plkey); });
  window.__ffPlugKinds = { reporters, tools, palettes, refreshReporters, refreshPalettes, exportFormat, importFormat, toggleReporter, call };
}
void MENU_SPEC;
