// Ductus – Feature-Code-Editor: Farben, Fehler in der Zeile, Vorschläge beim Tippen, Bausteine
// Technik: farbiges <pre> hinter der Textarea (Text der Textarea durchsichtig, Cursor sichtbar).
const KW = new Set(['feature', 'lookup', 'sub', 'substitute', 'by', 'from', 'pos', 'position', 'enum', 'enumerate', 'ignore', 'rsub', 'reversesub', 'script', 'language', 'languagesystem', 'lookupflag', 'markClass', 'anchor', 'table', 'include', 'useExtension', 'exclude_dflt', 'include_dflt', 'required', 'NULL', 'RightToLeft', 'IgnoreMarks', 'IgnoreBaseGlyphs', 'IgnoreLigatures', 'MarkAttachmentType', 'UseMarkFilteringSet', 'featureNames', 'name', 'sizemenuname', 'parameters', 'cvParameters', 'FeatUILabelNameID', 'FeatUITooltipTextNameID', 'SampleTextNameID', 'ParamUILabelNameID', 'Character', 'condition', 'mark', 'base', 'ligature', 'cursive', 'ligComponent', 'contourpoint', 'device', 'delete', 'standalone']);
import { tokenAt, tokenValue } from './featokens.js';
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
    const pool = word.startsWith('@') ? ctx.classes() : [...KW].concat(ctx.names()); const lw = word.toLowerCase();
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
  ta.addEventListener('click', (e) => { if (!e.altKey) return; const t = tokenAt(ta.value, ta.selectionStart); if (!t) return; e.preventDefault(); showToken(t.text, e.clientX, e.clientY); });
  pop.addEventListener('mousedown', (e) => { const d = e.target.closest('[data-ac]'); if (d) { e.preventDefault(); acTake(+d.dataset.ac); } });
  // ---- Bausteine ----
  const acts = wrap.parentNode.parentNode && wrap.parentNode.parentNode.querySelector('.fiActs');
  if (acts && !acts.querySelector('#feaSnip')) {
    const b = document.createElement('button'); b.className = 'btn'; b.id = 'feaSnip'; b.textContent = 'Snippets'; b.title = 'Insert a ready-made piece of feature code at the cursor'; acts.insertBefore(b, acts.querySelector('#feaUpdate'));
    b.addEventListener('click', (e) => { e.stopPropagation(); let m = document.getElementById('feaSnipMenu'); if (m) { m.remove(); return; }
      m = document.createElement('div'); m.id = 'feaSnipMenu'; m.className = 'feaPop'; const r = b.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = Math.max(8, r.top - 8 - SNIPPETS.length * 27) + 'px';
      m.innerHTML = '<div class="feaHead">Snippets</div>' + SNIPPETS.map(([l], i) => '<button data-snip="' + i + '">' + esc(l) + '</button>').join(''); document.body.appendChild(m);
      m.addEventListener('mousedown', (ev) => { const d = ev.target.closest('[data-snip]'); if (!d) return; ev.preventDefault(); const code = SNIPPETS[+d.dataset.snip][1]; const s = ta.selectionStart; const pre0 = ta.value.slice(0, s); const lead = pre0 && !pre0.endsWith('\n') ? '\n' : ''; ta.focus(); ta.setRangeText(lead + code + '\n', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); m.remove(); });
      setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0); });
  }
}
export { SNIPPETS };

export function showToken(text, x, y) {
  let m = document.getElementById('feaTokPop'); if (m) m.remove(); m = document.createElement('div'); m.id = 'feaTokPop'; m.className = 'feaPop'; m.style.left = x + 8 + 'px'; m.style.top = y + 12 + 'px';
  let body; try { const r = tokenValue(text); body = r.kind === 'number' ? '<div class="feaTokVal">= ' + esc(String(r.value)) + '</div><div class="hint">in master ' + esc(String(window.__ff ? window.__ff.app.master : '')) + '</div>' : '<div class="hint">' + r.list.length + ' glyph' + (r.list.length === 1 ? '' : 's') + '</div><div class="feaTokList">' + (r.list.map(esc).join(' ') || '<i>none</i>') + '</div>'; }
  catch (err) { body = '<div class="feaTokErr">' + esc(String(err.message || err)) + '</div>'; }
  m.innerHTML = '<div class="feaHead">' + esc(text) + '</div>' + body; document.body.appendChild(m);
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  return m;
}
