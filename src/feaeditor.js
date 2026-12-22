// Ductus – Feature-Code-Editor: Farben, Fehler in der Zeile, Vorschläge beim Tippen, Bausteine
// Technik: farbiges <pre> hinter der Textarea (Text der Textarea durchsichtig, Cursor sichtbar).
const KW = new Set(['feature', 'lookup', 'sub', 'substitute', 'by', 'from', 'pos', 'position', 'enum', 'enumerate', 'ignore', 'rsub', 'reversesub', 'script', 'language', 'languagesystem', 'lookupflag', 'markClass', 'anchor', 'table', 'include', 'useExtension', 'exclude_dflt', 'include_dflt', 'required', 'NULL', 'RightToLeft', 'IgnoreMarks', 'IgnoreBaseGlyphs', 'IgnoreLigatures', 'MarkAttachmentType', 'UseMarkFilteringSet', 'featureNames', 'name', 'sizemenuname', 'parameters', 'cvParameters', 'FeatUILabelNameID', 'FeatUITooltipTextNameID', 'SampleTextNameID', 'ParamUILabelNameID', 'Character', 'condition', 'mark', 'base', 'ligature', 'cursive', 'ligComponent', 'contourpoint', 'device', 'delete', 'standalone']);
import { tokenAt, tokenValue } from './featokens.js';
import { app, saveSettings, toast } from './app.js';
import { parsePlist } from '../engine/glyphsfile.js';
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export function highlightFea(code, errLines = new Set()) {
  return code.split('\n').map((line, i) => {
    let h = ''; let rest = line; let prevKw = '';
    const re = /(#.*$)|("[^"]*"?)|(\$\[[^\]]*\]?|\$\{[^}]*\}?|\$\w+)|(@[\w.\-]+)|(-?\d+(?:\.\d+)?)|([A-Za-z_\\][\w.\-]*)|(\s+)|(.)/y;
    let m; re.lastIndex = 0;
    while (re.lastIndex < rest.length && (m = re.exec(rest))) {
      const [t, com, str, tok, cls, num, word, ws] = m;
      if (com !== undefined) { h += (/^#\s*(ifn?def|else|endif)\b/.test(com) ? '<span class="fk">' : '<span class="fc">') + esc(com) + '</span>'; continue; }
      if (str !== undefined) { h += '<span class="fs">' + esc(str) + '</span>'; continue; }
      if (tok !== undefined) { h += '<span class="ft">' + esc(tok) + '</span>'; continue; }
      if (cls !== undefined) { h += '<span class="fl">' + esc(cls) + '</span>'; continue; }
      if (num !== undefined) { h += '<span class="fn">' + esc(num) + '</span>'; continue; }
      if (word !== undefined) {
        if (KW.has(word)) { h += '<span class="fk">' + word + '</span>'; prevKw = word; continue; }
        if (prevKw === 'feature' || prevKw === 'lookup' || prevKw === 'script' || prevKw === 'language' || /^\s*\}\s*$/.test(line.slice(0, m.index))) { h += '<span class="fg">' + esc(word) + '</span>'; prevKw = ''; continue; }
        h += esc(word); prevKw = ''; continue;
      }
      if (ws !== undefined) { h += ws; continue; }
      h += t === "'" ? '<span class="fk">\'</span>' : esc(t);
    }
    return errLines.has(i + 1) ? '<span class="feErrLine">' + (h || ' ') + '</span>' : h;
  }).join('\n') + '\n ';
}

const SNIPPETS = [
  ['Ligature', 'sub f i by f_i;'],
  ['Alternates (salt, aalt)', 'sub a from [a.alt1 a.alt2];'],
  ['Contextual substitution', "sub a' b by a.alt;"],
  ['Ignore rule', "ignore sub a b' c;\nsub b' c by b.alt;"],
  ['Lookup with flag', 'lookup MyLookup {\n    lookupflag IgnoreMarks;\n    sub a by a.alt;\n} MyLookup;'],
  ['Language-specific (locl)', 'script latn;\nlanguage TRK;\nsub i by i.loclTRK;'],
  ['Kerning pair', 'pos A V -40;'],
  ['Kerning exception (enum)', 'enum pos [A Aacute] V -40;'],
  ['Mark to base', 'markClass acutecomb <anchor 0 500> @TOP;\npos base a <anchor 250 500> mark @TOP;'],
  ['Only in the variable font', '#ifdef VARIABLE\ncondition 600 < wght;\nsub dollar by dollar.rvrn;\n#endif'],
  ['Static and variable branch', '#ifdef VARIABLE\n    # code for the variable font\n#else\n    # code for static instances\n#endif'],
  ['Stylistic set name', 'featureNames {\n    name "Alternate a";\n};'],
  ['Class', '@Vowels = [a e i o u];'],
];

// ta: #feaCode, ctx: { names(), classes(), onChange(), check() }
export function enhanceFeaEditor(ta, ctx) {
  if (!ta || ta.dataset.enh) return; ta.dataset.enh = '1';
  const wrap = document.createElement('div'); wrap.className = 'feaEd'; ta.parentNode.insertBefore(wrap, ta);
  const pre = document.createElement('pre'); pre.className = 'feaHl'; pre.setAttribute('aria-hidden', 'true'); wrap.appendChild(pre); wrap.appendChild(ta); ta.classList.add('feaTa');
  let errs = new Set();
  const paint = () => { pre.innerHTML = highlightFea(ta.value, errs); pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; };
  ta.__paint = paint; ta.__setErrors = (lines) => { errs = new Set(lines.filter(Boolean)); paint(); const nums = document.getElementById('feaNums'); if (nums) nums.innerHTML = Array.from({ length: (ta.value.match(/\n/g) || []).length + 1 }, (_, i) => (errs.has(i + 1) ? '<b class="feErrNum">' + (i + 1) + '</b>' : i + 1)).join('\n'); };
  paint();
  let last = ta.value; ta.addEventListener('keyup', () => { if (ta.value !== last) { last = ta.value; paint(); } });
  ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; });
  let live = 0; ta.addEventListener('input', () => { paint(); clearTimeout(live); live = setTimeout(() => { if (ctx.check && ta.isConnected) ctx.check(true); }, 900); acUpdate(); });
  // ---- Vorschläge ----
  const pop = document.createElement('div'); pop.className = 'feaAc'; pop.hidden = true; wrap.appendChild(pop); let items = [], selI = 0, word = '';
  const cw = (() => { const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(ta).font; return c.measureText('0000000000').width / 10 || 7.2; })();
  function acUpdate() {
    const s = ta.selectionStart; if (s !== ta.selectionEnd) return acHide(); const before = ta.value.slice(0, s); const m = /[@\w.\-\\]+$/.exec(before); const line = before.split('\n').pop();
    if (!m || m[0].length < 2 || /#/.test(line)) return acHide(); word = m[0];
    const lookups = () => { const all = (app.font ? app.font.project.features || '' : '') + '\n' + ta.value; return [...new Set([...all.matchAll(/\blookup\s+([A-Za-z_][\w.\-]*)\s*(?:\{|useExtension)/g)].map((x) => x[1]))]; }; /* Handbuch: Vorschläge auch für Lookup-Namen */
    const pool = word.startsWith('@') ? ctx.classes() : /\blookup\s+[\w.\-]*$/.test(line) ? lookups() : [...KW].concat(ctx.names(), lookups()); const lw = word.toLowerCase();
    const a = pool.filter((x) => x.startsWith(word) && x !== word), b = pool.filter((x) => !x.startsWith(word) && x.toLowerCase().startsWith(lw) && x !== word);
    items = [...new Set(a.concat(b))].slice(0, 8); if (!items.length) return acHide(); selI = 0;
    const ln = before.split('\n').length - 1, col = line.length - word.length; const cs = getComputedStyle(ta); const lh = parseFloat(cs.lineHeight) || 18;
    pop.style.left = Math.max(0, parseFloat(cs.paddingLeft) + col * cw - ta.scrollLeft) + 'px'; pop.style.top = (parseFloat(cs.paddingTop) + (ln + 1) * lh - ta.scrollTop + 2) + 'px';
    pop.innerHTML = items.map((x, i) => '<div class="feaAcI' + (i === selI ? ' on' : '') + '" data-ac="' + i + '">' + esc(x) + (KW.has(x) ? ' <i>keyword</i>' : x.startsWith('@') ? ' <i>class</i>' : '') + '</div>').join(''); pop.hidden = false;
  }
  function acHide() { pop.hidden = true; items = []; }
  function acTake(i) { const x = items[i]; if (x == null) return; const s = ta.selectionStart; ta.setRangeText(x, s - word.length, s, 'end'); acHide(); ta.dispatchEvent(new Event('input', { bubbles: true })); acHide(); }
  ta.addEventListener('keydown', (e) => {
    if (pop.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); selI = (selI + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; pop.querySelectorAll('.feaAcI').forEach((d, i) => d.classList.toggle('on', i === selI)); }
    else if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); acTake(selI); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); acHide(); }
  }, true);
  ta.addEventListener('blur', () => setTimeout(acHide, 150)); ta.addEventListener('click', acHide);
  /* Alt-Klick auf ein Token: Wert bzw. passende Glyphen zeigen (wie Option-Klick in Glyphs) */
  ta.addEventListener('click', (e) => { if (!e.altKey) return; const t = tokenAt(ta.value, ta.selectionStart); if (t) { e.preventDefault(); showToken(t.text, e.clientX, e.clientY); return; }
    /* Alt-Klick auf Glyphen- oder Klassennamen: Vorschau der Glyphe(n) */
    const v = ta.value, i = ta.selectionStart; let a = i, z = i; while (a > 0 && /[\w.\-@]/.test(v[a - 1])) a--; while (z < v.length && /[\w.\-]/.test(v[z])) z++; const w = v.slice(a, z); if (!w) return;
    let names = null; if (w.startsWith('@')) { const m = new RegExp('(^|\\n)\\s*' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*=\\s*\\[([^\\]]*)\\]').exec(v); names = m ? m[2].split(/\s+/).filter(Boolean).flatMap((n) => (n.startsWith('@') ? [] : [n])) : null; } else if (app.font.glyph(w)) names = [w];
    if (names) { e.preventDefault(); showGlyphs(w, names, e.clientX, e.clientY); } });
  /* Strg+F: Suchleiste über dem Code */
  ta.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); e.stopPropagation(); openFind(ta); } });
  pop.addEventListener('mousedown', (e) => { const d = e.target.closest('[data-ac]'); if (d) { e.preventDefault(); acTake(+d.dataset.ac); } });
  // ---- Bausteine ----
  const acts = wrap.parentNode.parentNode && wrap.parentNode.parentNode.querySelector('.fiActs');
  if (acts && !acts.querySelector('#feaSnip')) {
    const b = document.createElement('button'); b.className = 'btn'; b.id = 'feaSnip'; b.textContent = 'Snippets'; b.title = 'Insert a ready-made piece of feature code at the cursor'; acts.insertBefore(b, acts.querySelector('#feaUpdate'));
    b.addEventListener('click', (e) => { e.stopPropagation(); let m = document.getElementById('feaSnipMenu'); if (m) { m.remove(); return; } openSnipMenu(b, ta); });
  }
}
export { SNIPPETS };
/* Snippet-Menü: eingebaute + eigene (Einstellungen dieses Computers, wie Glyphs' Snippet-Ordner), Auswahl als Snippet sichern, .plist importieren */
const own = () => (app.settings.feaSnippets || []);
/* Handbuch: FeatureSnippetsNAME.plist im ASCII-Format „( { title = …; code = …; }, … )“; der Name hinter FeatureSnippets wird zur Gruppe */
function fromAscii(text, group) { let v; try { v = parsePlist(text); } catch (e) { throw new Error('not a valid .plist file'); } const out = [];
  const add = (o, t) => { if (o && typeof o === 'object' && o.code != null) out.push({ title: String(o.title || o.name || t || 'Snippet'), code: String(o.code), ...(group ? { group } : {}) }); else if (typeof o === 'string' && t) out.push({ title: t, code: o, ...(group ? { group } : {}) }); };
  if (Array.isArray(v)) v.forEach((o) => add(o)); else if (v && typeof v === 'object') for (const k of Object.keys(v)) add(v[k], k); return out; }
export function parseSnippetPlist(text, fileName) {
  const gm = /^FeatureSnippets(.+?)\.plist$/i.exec(String(fileName || '').split(/[\\/]/).pop()); const group = gm ? gm[1] : '';
  if (!/^\s*(<\?xml|<!DOCTYPE|<plist)/i.test(text)) return fromAscii(text, group);
  const doc = new DOMParser().parseFromString(text, 'application/xml'); if (doc.querySelector('parsererror')) throw new Error('not a valid .plist file'); const out = [];
  const val = (el) => (el ? el.textContent : '');
  const dictPairs = (d) => { const kids = [...d.children]; const r = []; for (let i = 0; i + 1 < kids.length; i += 2) if (kids[i].tagName === 'key') r.push([kids[i].textContent, kids[i + 1]]); return r; };
  const root = doc.querySelector('plist > *'); if (!root) return out;
  if (root.tagName === 'array') { for (const d of root.children) if (d.tagName === 'dict') { const o = Object.fromEntries(dictPairs(d).map(([k, v]) => [k.toLowerCase(), val(v)])); if (o.code) out.push({ title: o.title || o.name || 'Snippet', code: o.code, ...(group ? { group } : {}) }); } }
  else if (root.tagName === 'dict') for (const [k, v] of dictPairs(root)) { if (v.tagName === 'string') out.push({ title: k, code: val(v) }); else if (v.tagName === 'dict') { const o = Object.fromEntries(dictPairs(v).map(([a, b]) => [a.toLowerCase(), val(b)])); if (o.code) out.push({ title: o.title || k, code: o.code }); } }
  return out;
}
function addOwn(list) { const cur = own().slice(); for (const x of list) { const i = cur.findIndex((y) => y.title === x.title && (y.group || '') === (x.group || '')); if (i >= 0) cur[i] = x; else cur.push(x); } app.settings.feaSnippets = cur; saveSettings(); }
/* Handbuch: Snippet-Ordner – FeatureSnippets*.plist darin erscheinen im Menü (Windows-App: Dokumente\\Ductus\\Snippets) */
let dirSnips = [];
export async function loadSnippetFolder() { try { const U = await import('./userscripts.js'); const files = await U.store.list('Snippets'); const out = []; for (const f of files) if (/\.plist$/i.test(f.name)) { try { out.push(...parseSnippetPlist(f.code, f.name).map((x) => ({ ...x, group: x.group || f.name.replace(/\.plist$/i, '') }))); } catch (e) { /* kaputte Datei überspringen */ } } dirSnips = out; } catch (e) { /* kein Ordner */ } return dirSnips; }
function openSnipMenu(b, ta) {
  loadSnippetFolder();
  const m = document.createElement('div'); m.id = 'feaSnipMenu'; m.className = 'feaPop'; const mine = own(); const selTxt = ta.value.slice(ta.selectionStart, ta.selectionEnd).trim();
  m.innerHTML = '<div class="feaHead">Snippets</div>' + SNIPPETS.map(([l], i) => '<button data-snip="' + i + '">' + esc(l) + '</button>').join('') +
    (dirSnips.length ? dirSnips.map((x, i) => (i === 0 || dirSnips[i - 1].group !== x.group ? '<div class="feaHead snipGrp">' + esc(x.group || 'Snippets Folder') + '</div>' : '') + '<button data-snip-dir="' + i + '" title="' + esc(x.code.slice(0, 200)) + '">' + esc(x.title) + '</button>').join('') : '') +
    (mine.length ? '<div class="feaHead">My Snippets</div>' + mine.map((x, i) => (x.group && (i === 0 || mine[i - 1].group !== x.group) ? '<div class="feaHead snipGrp">' + esc(x.group) + '</div>' : '') + '<div class="snipOwn"><button data-snip-own="' + i + '" title="' + esc(x.code.slice(0, 200)) + '">' + esc(x.title) + '</button><button class="snipDel" data-snip-del="' + i + '" title="Remove this snippet">×</button></div>').join('') : '') +
    '<hr><div class="snipSave"><input id="snipTitle" placeholder="' + (selTxt ? 'Name for the selected code' : 'Select code first to save it') + '" spellcheck="false"' + (selTxt ? '' : ' disabled') + '><button data-snip-save' + (selTxt ? '' : ' disabled') + '>Save</button></div><button data-snip-import>Import Snippets (.plist)…</button><button data-snip-folder>Show Snippets Folder</button>';
  document.body.appendChild(m); const r = b.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = Math.max(8, r.top - 8 - m.offsetHeight) + 'px';
  const insert = (code) => { const s0 = ta.selectionStart; const pre0 = ta.value.slice(0, s0); const lead = pre0 && !pre0.endsWith('\n') ? '\n' : ''; ta.focus(); ta.setRangeText(lead + code + '\n', s0, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); m.remove(); };
  m.addEventListener('mousedown', (ev) => { const d = ev.target.closest('button'); if (!d || d.disabled) return; ev.preventDefault();
    if (d.dataset.snip != null) return insert(SNIPPETS[+d.dataset.snip][1]);
    if (d.dataset.snipOwn != null) return insert(own()[+d.dataset.snipOwn].code);
    if (d.dataset.snipDir != null) return insert(dirSnips[+d.dataset.snipDir].code);
    if (d.dataset.snipFolder != null) { m.remove(); import('./userscripts.js').then(async (U) => { if (!(await U.store.openFolder('Snippets'))) toast('The snippets folder is Documents\\Ductus\\Snippets in the Ductus app for Windows. Here, use Import Snippets (.plist)….', 'info', 6000); }); return; }
    if (d.dataset.snipDel != null) { const c = own().slice(); c.splice(+d.dataset.snipDel, 1); app.settings.feaSnippets = c; saveSettings(); m.remove(); openSnipMenu(b, ta); return; }
    if (d.dataset.snipSave != null) { const t = m.querySelector('#snipTitle').value.trim() || 'My Snippet'; addOwn([{ title: t, code: selTxt }]); toast('Snippet “' + t + '” saved.', 'ok'); m.remove(); return; }
    if (d.dataset.snipImport != null) { m.remove(); const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.plist'; inp.multiple = true; inp.onchange = async () => { let n = 0; for (const f of inp.files) { try { const l = parseSnippetPlist(await f.text(), f.name); addOwn(l); n += l.length; } catch (er) { toast(f.name + ': ' + er.message, 'err'); } } if (n) toast(n + ' snippet' + (n === 1 ? '' : 's') + ' imported.', 'ok'); }; inp.click(); }
  });
  m.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'snipTitle') { ev.preventDefault(); m.querySelector('[data-snip-save]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); } ev.stopPropagation(); });
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
}
window.__ffSnip = { parseSnippetPlist, loadSnippetFolder }; setTimeout(loadSnippetFolder, 3000);

export function showToken(text, x, y) {
  let m = document.getElementById('feaTokPop'); if (m) m.remove(); m = document.createElement('div'); m.id = 'feaTokPop'; m.className = 'feaPop'; m.style.left = x + 8 + 'px'; m.style.top = y + 12 + 'px';
  let body; try { const r = tokenValue(text); body = r.kind === 'number' ? '<div class="feaTokVal">= ' + esc(String(r.value)) + '</div><div class="hint">in master ' + esc(String(window.__ff ? window.__ff.app.master : '')) + '</div>' : '<div class="hint">' + r.list.length + ' glyph' + (r.list.length === 1 ? '' : 's') + '</div><div class="feaTokList">' + (r.list.map(esc).join(' ') || '<i>none</i>') + '</div>'; }
  catch (err) { body = '<div class="feaTokErr">' + esc(String(err.message || err)) + '</div>'; }
  m.innerHTML = '<div class="feaHead">' + esc(text) + '</div>' + body; document.body.appendChild(m);
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  return m;
}

/* Vorschau von Glyphen (Alt-Klick auf Namen/Klassen) */
export async function showGlyphs(title, names, x, y) {
  let m = document.getElementById('feaTokPop'); if (m) m.remove(); m = document.createElement('div'); m.id = 'feaTokPop'; m.className = 'feaPop'; m.style.left = x + 8 + 'px'; m.style.top = y + 12 + 'px';
  const ok = names.filter((n) => app.font.glyph(n)); const miss = names.filter((n) => !app.font.glyph(n));
  m.innerHTML = '<div class="feaHead">' + esc(title) + '</div><div class="hint">' + ok.length + ' glyph' + (ok.length === 1 ? '' : 's') + (miss.length ? ', missing: ' + esc(miss.slice(0, 6).join(' ')) : '') + '</div><canvas class="feaGlyphCv" width="10" height="10"></canvas>';
  document.body.appendChild(m);
  const { glyphAt } = await import('./vfpreview.js'); const { masterLocs } = await import('./layers.js'); const { tracePath } = await import('./geom.js');
  const cv = m.querySelector('canvas'); const upm = +app.font.project.unitsPerEm || 1000; const H = 64, sc = (H * 0.7) / upm, base = H * 0.8; const mo = app.font.project.masters.find((q) => q.name === app.master) || app.font.project.masters[0];
  const gl = ok.slice(0, 40).map((n) => glyphAt(n, masterLocs(mo))).filter(Boolean); const W = Math.min(420, Math.max(60, gl.reduce((s2, g) => s2 + (g.width || upm * 0.5) * sc + 6, 8)));
  const dpr = window.devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#1d2a44';
  let px = 4; const path = new Path2D(); for (const g of gl) { const ox = px; for (const P2 of g.paths) tracePath(path, P2, (q) => [ox + q[0] * sc, base - q[1] * sc]); px += (g.width || upm * 0.5) * sc + 6; if (px > W) break; } ctx.fill(path, 'nonzero');
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  return m;
}
/* Suchleiste im Feature-Code */
function openFind(ta) {
  const wrap = ta.parentNode; let bar = wrap.parentNode.querySelector('.feaFind');
  if (!bar) { bar = document.createElement('div'); bar.className = 'feaFind'; bar.innerHTML = '<input class="feaFindQ" placeholder="Find in code" spellcheck="false"><span class="feaFindN muted"></span><button class="pbtn" data-ff="-1" title="Previous (Shift+Enter)">‹</button><button class="pbtn" data-ff="1" title="Next (Enter)">›</button><button class="pbtn" data-ff="x" title="Close (Esc)">×</button>'; wrap.parentNode.insertBefore(bar, wrap); }
  const q = bar.querySelector('.feaFindQ'); const n = bar.querySelector('.feaFindN'); if (ta.selectionEnd > ta.selectionStart && ta.selectionEnd - ta.selectionStart < 60) q.value = ta.value.slice(ta.selectionStart, ta.selectionEnd);
  const hits = () => { const s = q.value; if (!s) return []; const out = []; const low = ta.value.toLowerCase(), ls = s.toLowerCase(); let i = low.indexOf(ls); while (i >= 0) { out.push(i); i = low.indexOf(ls, i + 1); } return out; };
  const go = (d) => { const h = hits(); n.textContent = h.length ? '' : q.value ? 'not found' : ''; if (!h.length) return; const cur = ta.selectionStart; let k = d > 0 ? h.findIndex((x) => x > cur) : h.map((x, j) => [x, j]).filter(([x]) => x < cur).map(([, j]) => j).pop(); if (k == null || k < 0) k = d > 0 ? 0 : h.length - 1; ta.focus(); ta.setSelectionRange(h[k], h[k] + q.value.length); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18; const ln = (ta.value.slice(0, h[k]).match(/\n/g) || []).length; ta.scrollTop = Math.max(0, (ln - 4) * lh); n.textContent = (k + 1) + ' of ' + h.length; q.focus(); };
  q.oninput = () => { const h = hits(); n.textContent = q.value ? (h.length ? h.length + ' found' : 'not found') : ''; };
  q.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') { e.preventDefault(); bar.remove(); ta.focus(); } };
  bar.onclick = (e) => { const b = e.target.closest('[data-ff]'); if (!b) return; if (b.dataset.ff === 'x') { bar.remove(); ta.focus(); } else go(+b.dataset.ff); };
  q.focus(); q.select(); q.oninput();
}
