// Axis Particles (wie Glyphs 4): Namensteile je Achse, daraus werden Instanzen (und Master) kombiniert.
// setting = { name: 'Regular' (Ersatzname), axes: [{ tag, stops: [{ name, value, elidable, active }] }], order: [tag…] }

const WEIGHT_NAMES = { hairline: 100, thin: 100, extralight: 200, ultralight: 200, light: 300, book: 400, regular: 400, normal: 400, roman: 400, medium: 500, semibold: 600, demibold: 600, demi: 600, bold: 700, extrabold: 800, ultrabold: 800, heavy: 900, black: 900, ultrablack: 950, extrablack: 950, fat: 900 };
const WIDTH_NAMES = { ultracondensed: 1, ultracompressed: 1, extracondensed: 2, extracompressed: 2, compressed: 2, condensed: 3, narrow: 3, semicondensed: 4, semicompressed: 4, semi: 4, normal: 5, regular: 5, medium: 5, semiexpanded: 6, semiextended: 6, semiwide: 6, expanded: 7, extended: 7, wide: 7, extraexpanded: 8, extraextended: 8, extrawide: 8, ultraexpanded: 9, ultraextended: 9, ultrawide: 9 };
const ELIDABLE = new Set(['regular', 'normal', 'roman', 'upright', 'book', 'text']);
const key = (s) => String(s || '').toLowerCase().replace(/[\s\-_]/g, '');

export function defaultElidable(name) { return ELIDABLE.has(key(name)); }

// Übliche Reihenfolge im Namen: Optische Größe, Breite, Stärke, eigene Achsen, Kursiv/Schräg
function rank(tag) { const r = { opsz: 0, wdth: 1, wght: 2, ital: 9, slnt: 8 }[tag]; return r === undefined ? 5 : r; }
export function defaultOrder(tags) { return tags.slice().sort((a, b) => rank(a) - rank(b)); }

function weightClassOf(stop, stops) {
  const n = WEIGHT_NAMES[key(stop.name)]; if (n) return Math.min(n, 1000);
  const v = +stop.value;
  // zwischen benannten Nachbarn interpolieren (z. B. „Wonky“ zwischen Regular und Black)
  const known = stops.filter((s) => WEIGHT_NAMES[key(s.name)]).map((s) => [+s.value, WEIGHT_NAMES[key(s.name)]]).sort((a, b) => a[0] - b[0]);
  const lo = known.filter((k) => k[0] <= v).pop(), hi = known.find((k) => k[0] >= v);
  const r50 = (x) => Math.max(1, Math.min(1000, Math.round(x / 50) * 50));
  if (lo && hi) return lo[0] === hi[0] ? lo[1] : r50(lo[1] + ((hi[1] - lo[1]) * (v - lo[0])) / (hi[0] - lo[0]));
  if (stops.every((s) => +s.value >= 100 && +s.value <= 1000 && +s.value % 50 === 0)) return v;
  if (lo || hi) return (lo || hi)[1];
  const sorted = stops.map((s) => +s.value).sort((a, b) => a - b); const i = sorted.indexOf(v);
  return sorted.length > 1 ? r50(100 + (800 * i) / (sorted.length - 1)) : 400;
}
function widthClassOf(stop) {
  const n = WIDTH_NAMES[key(stop.name)]; if (n) return n;
  const v = +stop.value; const T = [[50, 1], [62.5, 2], [75, 3], [87.5, 4], [100, 5], [112.5, 6], [125, 7], [150, 8], [200, 9]];
  let best = 5, d = Infinity; for (const [p, c] of T) if (Math.abs(p - v) < d) { d = Math.abs(p - v); best = c; } return best;
}
const isItalicStop = (tag, s) => (tag === 'ital' && +s.value >= 1) || (tag === 'slnt' && +s.value !== 0) || /italic|oblique|kursiv|slanted/i.test(s.name);

// Alle Kombinationen der aktiven Stopps → Instanzen
// axes: Achsen der Schrift [{tag,name}], Rückgabe: [{ name, loc, locs?, weightClass, widthClass?, isItalic?, isBold?, linkStyle?, particles:{tag:name} }]
export function particleInstances(setting, fontAxes, defaults = {}) {
  const tags = fontAxes.map((a) => (a.tag || 'wght').trim());
  const byTag = new Map((setting.axes || []).map((a) => [a.tag, (a.stops || []).filter((s) => s.active !== false && String(s.name || '').trim() !== '')]));
  // Achsen ohne Stopps bleiben am Standardwert (defaults[tag]) und tragen keinen Namen bei
  const lists = tags.map((t) => (byTag.get(t) && byTag.get(t).length ? byTag.get(t) : [null]));
  const order = (setting.order && setting.order.length ? setting.order.filter((t) => tags.includes(t)).concat(defaultOrder(tags).filter((t) => !(setting.order || []).includes(t))) : defaultOrder(tags));
  const fallback = String(setting.name || 'Regular').trim() || 'Regular';
  const out = [];
  const rec = (ai, cur) => {
    if (ai === tags.length) {
      const locs = tags.map((t, a) => (cur[a] ? +cur[a].value : +(defaults[t] === undefined ? 0 : defaults[t])));
      const parts = order.map((t) => { const s = cur[tags.indexOf(t)]; return s && !(s.elidable === undefined ? defaultElidable(s.name) : s.elidable) ? String(s.name).trim() : ''; }).filter(Boolean);
      const italic = tags.some((t, a) => cur[a] && isItalicStop(t, cur[a]));
      let name = parts.join(' ');
      if (!name) name = fallback;
      const o = { name, loc: locs[0], weightClass: 400, particles: {} };
      if (tags.length > 1) o.locs = locs;
      tags.forEach((t, a) => { if (cur[a]) o.particles[t] = cur[a].name; });
      const wi = tags.indexOf('wght'); if (wi >= 0 && cur[wi]) o.weightClass = weightClassOf(cur[wi], byTag.get('wght'));
      else if (wi < 0 && cur[0]) { const n = WEIGHT_NAMES[key(cur[0].name)]; if (n) o.weightClass = n; }
      const di = tags.indexOf('wdth'); if (di >= 0 && cur[di]) { const wc = widthClassOf(cur[di]); if (wc !== 5) o.widthClass = wc; }
      if (italic) o.isItalic = true;
      out.push(o); return;
    }
    for (const s of lists[ai]) { cur[ai] = s; rec(ai + 1, cur); }
  };
  rec(0, []);
  // Doppelte Namen eindeutig machen
  const seen = new Map(); for (const o of out) { const n = seen.get(o.name) || 0; seen.set(o.name, n + 1); if (n) o.name += ' ' + (n + 1); }
  // Style-Linking wie bei Glyphs: Bold → von Regular, Italic → von der aufrechten Entsprechung
  const wTag = tags.includes('wght') ? 'wght' : null;
  const sig = (o, skip) => tags.filter((t) => t !== skip && t !== 'ital' && t !== 'slnt').map((t) => o.particles[t] || '').join('|');
  for (const o of out) {
    const w = wTag ? o.particles[wTag] : null;
    if (w && key(w) === 'bold') {
      const reg = out.find((x) => x !== o && !!x.isItalic === !!o.isItalic && x.weightClass === 400 && sig(x, wTag) === sig(o, wTag));
      if (reg) { o.isBold = true; o.linkStyle = reg.name; }
    } else if (o.isItalic) {
      const up = out.find((x) => !x.isItalic && sig(x) === sig(o));
      if (up && up.name !== o.name) o.linkStyle = up.name;
    }
  }
  return out;
}

// Master aus Partikeln: je Achse [{name, value}] (meist Minimum/Maximum), Kreuzprodukt wie „Add Masters…“ in Glyphs 4
export function particleMasters(perAxis, fontAxes) {
  const tags = fontAxes.map((a) => (a.tag || 'wght').trim());
  const lists = tags.map((t) => (perAxis[t] || []).filter((s) => String(s.name || '').trim()));
  if (lists.some((l) => !l.length)) throw new Error('Jede Achse braucht mindestens einen Namen und Wert.');
  const order = defaultOrder(tags); const out = [];
  const rec = (ai, cur) => {
    if (ai === tags.length) {
      const locs = cur.map((s) => +s.value);
      const all = order.map((t) => cur[tags.indexOf(t)]); const kept = all.filter((x) => !(x.elidable === undefined ? defaultElidable(x.name) : x.elidable)).map((x) => String(x.name).trim());
      const name = kept.length ? kept.join(' ') : all.map((x) => String(x.name).trim()).filter((n, i, a) => a.indexOf(n) === i).join(' ');
      out.push(tags.length > 1 ? { name, loc: locs[0], locs } : { name, loc: locs[0] }); return;
    }
    for (const s of lists[ai]) { cur[ai] = s; rec(ai + 1, cur); }
  };
  rec(0, []);
  return out;
}

// Erzeugte Instanzen in die Liste übernehmen: frühere unveränderte Partikel-Instanzen derselben Einstellung ersetzen,
// von Hand geänderte (edited) bleiben stehen.
export function mergeParticleInstances(instances, generated, settingName) {
  const keep = (instances || []).filter((i) => !(i.fromParticles === settingName && !i.edited));
  const names = new Set(keep.map((i) => i.name));
  const added = generated.filter((g) => !names.has(g.name)).map((g) => ({ ...g, fromParticles: settingName }));
  return { instances: keep.concat(added), added: added.length, skipped: generated.length - added.length };
}
