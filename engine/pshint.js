// PostScript-Hinting-Grundlagen wie in Glyphs: Ausrichtungszonen (BlueValues/OtherBlues) und Standard-Stämme
// (StdHW/StdVW, StemSnap) in das Private DICT der CFF-Tabelle schreiben.
function encInt(v) {
  v = Math.round(v);
  if (v >= -107 && v <= 107) return [v + 139];
  if (v >= 108 && v <= 1131) { v -= 108; return [(v >> 8) + 247, v & 255]; }
  if (v >= -1131 && v <= -108) { v = -v - 108; return [(v >> 8) + 251, v & 255]; }
  return [28, (v >> 8) & 255, v & 255];
}
function encOp(op) { return op >= 1200 ? [12, op - 1200] : [op]; }
// BlueScale so wählen, dass die höchste Zone noch unterdrückt wird (Adobe-Regel: maxZone × BlueScale < 1)
export function fitBlueScale(zones, blueScale) {
  const mx = Math.max(0, ...zones.map((z) => z[1] - z[0])); const lim = mx > 0 ? 1 / (mx + 1) : Infinity;
  if (blueScale != null && blueScale !== '' && !isNaN(+blueScale)) return { value: +blueScale, warn: +blueScale * mx >= 1 ? 'blueScale ' + blueScale + ' is too large for a zone of ' + mx + ' units (must be below ' + lim.toFixed(6) + ').' : '' };
  return { value: mx >= 25 ? +lim.toFixed(6) : null, warn: '' };
}
// Grenzen der Zonen wie Adobe/Glyphs: höchstens 7 Paare BlueValues (Grundlinie + 6 oben), 5 Paare OtherBlues, Abstand ≥ 2×BlueFuzz+1
export function checkZones(blues, other, fuzz = 1) {
  const w = []; if (blues.length > 7) w.push('Too many alignment zones above the baseline: ' + blues.length + ' (max. 7 including the baseline zone); the rest are dropped.');
  if (other.length > 5) w.push('Too many alignment zones below the baseline: ' + other.length + ' (max. 5); the rest are dropped.');
  const all = blues.concat(other).slice().sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < all.length; i++) if (all[i][0] - all[i - 1][1] < 2 * fuzz + 1) w.push('Alignment zones ' + all[i - 1].join('/') + ' and ' + all[i].join('/') + ' are closer than ' + (2 * fuzz + 1) + ' units.');
  return w;
}
// zones: [[bottom, top], …] (Basislinie, x-Höhe …), other: Unterlängen-Zonen
// Kommazahl als CFF-Real (Halbbytes: 0–9, a = Punkt, b = E, c = E−, e = Minus, f = Ende)
export function encReal(v) {
  let s = String(+v); if (/e/i.test(s)) s = (+v).toExponential().replace('e+', 'E').replace('e-', 'E-');
  const nib = []; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (ch >= '0' && ch <= '9') nib.push(+ch); else if (ch === '.') nib.push(10); else if (ch === '-') nib.push(14); else if (ch === 'E') { if (s[i + 1] === '-') { nib.push(12); i++; } else nib.push(11); } }
  nib.push(15); if (nib.length % 2) nib.push(15);
  const out = [30]; for (let i = 0; i < nib.length; i += 2) out.push((nib[i] << 4) | nib[i + 1]); return out;
}
export function makePrivateDict({ blues = [], otherBlues = [], familyBlues = [], familyOtherBlues = [], stdHW, stdVW, snapH = [], snapV = [], blueScale = null, blueShift = null, blueFuzz = null }) {
  const out = [];
  const delta = (arr) => { let prev = 0; const r = []; for (const v of arr) { r.push(...encInt(v - prev)); prev = v; } return r; };
  const flat = (zs) => zs.slice().sort((a, b) => a[0] - b[0]).flat();
  if (blues.length) { out.push(...delta(flat(blues.slice(0, 7))), 6); }
  if (otherBlues.length) { out.push(...delta(flat(otherBlues.slice(0, 5))), 7); }
  if (familyBlues.length) { out.push(...delta(flat(familyBlues.slice(0, 7))), 8); }
  if (familyOtherBlues.length) { out.push(...delta(flat(familyOtherBlues.slice(0, 5))), 9); }
  if (stdHW) out.push(...encInt(stdHW), 10);
  if (stdVW) out.push(...encInt(stdVW), 11);
  if (blueScale != null && blueScale !== '' && !isNaN(+blueScale)) out.push(...encReal(blueScale), ...encOp(1209));
  if (blueShift != null && blueShift !== '' && !isNaN(+blueShift) && +blueShift !== 7) out.push(...encInt(blueShift), ...encOp(1210));
  if (blueFuzz != null && blueFuzz !== '' && !isNaN(+blueFuzz) && +blueFuzz !== 1) out.push(...encInt(blueFuzz), ...encOp(1211));
  if (snapH.length > 1) out.push(...delta(snapH.slice().sort((a, b) => a - b)), ...encOp(1212));
  if (snapV.length > 1) out.push(...delta(snapV.slice().sort((a, b) => a - b)), ...encOp(1213));
  return Uint8Array.from(out);
}
// CFF-Tabelle: leeres Private DICT (am Tabellenende) durch neues ersetzen
export function setPrivateDict(cff, priv) {
  const u = cff; const hdr = u[2];
  const readIndex = (pos) => {
    const count = (u[pos] << 8) | u[pos + 1]; if (!count) return { start: pos, end: pos + 2, items: [] };
    const os = u[pos + 2]; const offs = [];
    for (let i = 0; i <= count; i++) { let v = 0; for (let k = 0; k < os; k++) v = (v << 8) | u[pos + 3 + i * os + k]; offs.push(v); }
    const dataStart = pos + 3 + (count + 1) * os - 1;
    return { start: pos, end: dataStart + offs[count], items: offs.slice(0, -1).map((o, i) => [dataStart + o, dataStart + offs[i + 1]]) };
  };
  const nameIdx = readIndex(hdr);
  const topIdx = readIndex(nameIdx.end);
  const [ts, te] = topIdx.items[0];
  // Operanden lesen bis Operator 18 (Private)
  let i = ts; const stack = [];
  while (i < te) {
    const b = u[i];
    if (b <= 21) {
      const op = b === 12 ? 1200 + u[i + 1] : b;
      if (op === 18) {
        const [sz, off] = stack.slice(-2);
        if (sz.val !== 0 || sz.len !== 1) return null; // nur leeres Private DICT ersetzen
        if (priv.length > 107) return null;
        if (off.val !== u.length) return null;
        const out = new Uint8Array(u.length + priv.length);
        out.set(u); out[sz.pos] = priv.length + 139; out.set(priv, u.length);
        return out;
      }
      stack.length = 0; i += b === 12 ? 2 : 1; continue;
    }
    if (b === 28) { stack.push({ val: (((u[i + 1] << 8) | u[i + 2]) << 16) >> 16, pos: i, len: 3 }); i += 3; }
    else if (b === 29) { stack.push({ val: (u[i + 1] << 24) | (u[i + 2] << 16) | (u[i + 3] << 8) | u[i + 4], pos: i, len: 5 }); i += 5; }
    else if (b === 30) { i++; while (i < te) { const n = u[i++]; if ((n & 15) === 15 || (n >> 4) === 15) break; } stack.push({ val: NaN, pos: i, len: 0 }); }
    else if (b >= 32 && b <= 246) { stack.push({ val: b - 139, pos: i, len: 1 }); i++; }
    else if (b >= 247 && b <= 250) { stack.push({ val: (b - 247) * 256 + u[i + 1] + 108, pos: i, len: 2 }); i += 2; }
    else if (b >= 251 && b <= 254) { stack.push({ val: -(b - 251) * 256 - u[i + 1] - 108, pos: i, len: 2 }); i += 2; }
    else i++;
  }
  return null;
}

// Stämme pro Glyphe (einfaches Autohinting wie „Autohint“ in Glyphs): gegenläufige waagrechte bzw. senkrechte Kanten
// paaren, die sich überlappen, und daraus nicht-überlappende hstem/vstem-Hinweise bilden.
/* zones (optional, Handbuch Autohint): [[unten, oben], …] – Kanten in Zonen werden bevorzugt; waagrechte Kanten in einer Zone ohne passenden Stamm
   bekommen einen Ghost Hint (obere Zone: Breite −20, untere Zone/Grundlinie: −21) */
export function findStems(commands, maxStem, overlap = false, zones = null) {
  const hE = [], vE = []; let x = 0, y = 0, sx = 0, sy = 0;
  const addH = (yy, a, b, dir) => hE.push({ p: yy, a: Math.min(a, b), b: Math.max(a, b), dir });
  const addV = (xx, a, b, dir) => vE.push({ p: xx, a: Math.min(a, b), b: Math.max(a, b), dir });
  const line = (x0, y0, x1, y1) => {
    if (Math.abs(y1 - y0) <= 0.5 && Math.abs(x1 - x0) >= 2) addH((y0 + y1) / 2, x0, x1, Math.sign(x1 - x0));
    else if (Math.abs(x1 - x0) <= 0.5 && Math.abs(y1 - y0) >= 2) addV((x0 + x1) / 2, y0, y1, Math.sign(y1 - y0));
  };
  for (const c of commands) {
    if (c.type === 'M') { x = sx = c.x; y = sy = c.y; }
    else if (c.type === 'L') { line(x, y, c.x, c.y); x = c.x; y = c.y; }
    else if (c.type === 'C' || c.type === 'Q') {
      const x1 = c.type === 'C' ? c.x1 : c.x1, y1 = c.type === 'C' ? c.y1 : c.y1, x2 = c.type === 'C' ? c.x2 : c.x1, y2 = c.type === 'C' ? c.y2 : c.y1;
      // waagrechte Tangente an einem Endpunkt einer Kurve = Extrempunkt (z. B. oben am o)
      const w = Math.max(4, Math.abs(c.x - x) / 3), h = Math.max(4, Math.abs(c.y - y) / 3);
      if (Math.abs(y1 - y) <= 0.5 && Math.abs(x1 - x) > 0.5) addH(y, x - w / 2, x + w / 2, Math.sign(x1 - x));
      if (Math.abs(y2 - c.y) <= 0.5 && Math.abs(c.x - x2) > 0.5) addH(c.y, c.x - w / 2, c.x + w / 2, Math.sign(c.x - x2));
      if (Math.abs(x1 - x) <= 0.5 && Math.abs(y1 - y) > 0.5) addV(x, y - h / 2, y + h / 2, Math.sign(y1 - y));
      if (Math.abs(x2 - c.x) <= 0.5 && Math.abs(c.y - y2) > 0.5) addV(c.x, c.y - h / 2, c.y + h / 2, Math.sign(c.y - y2));
      x = c.x; y = c.y;
    } else if (c.type === 'Z') { line(x, y, sx, sy); x = sx; y = sy; }
  }
  // Umlaufsinn: bei gegen den Uhrzeigersinn laufenden Außenkonturen (CFF) läuft die untere Kante eines Balkens nach rechts
  let area = 0; { let px = 0, py = 0, fx = 0, fy = 0; for (const c of commands) { if (c.type === 'M') { fx = px = c.x; fy = py = c.y; } else if (c.type === 'Z') { area += px * fy - fx * py; px = fx; py = fy; } else { area += px * c.y - c.x * py; px = c.x; py = c.y; } } }
  const sgn = area >= 0 ? 1 : -1;
  const pair = (E, lowDir) => {
    const cands = [];
    for (const e1 of E) for (const e2 of E) {
      if (e2.p <= e1.p || e1.dir !== lowDir * sgn || e2.dir !== -lowDir * sgn) continue;
      const wdt = e2.p - e1.p; if (wdt < 3 || wdt > maxStem) continue;
      const ov = Math.min(e1.b, e2.b) - Math.max(e1.a, e2.a); if (ov <= 0) continue;
      const inZ = (v) => !!(zones && lowDir === 1 && zones.some((z) => v >= z[0] - 1 && v <= z[1] + 1)); /* Stamm mit Kante in einer Zone zuerst */
      cands.push({ lo: Math.round(e1.p), hi: Math.round(e2.p), score: wdt - ov * 0.25 - (inZ(e1.p) || inZ(e2.p) ? maxStem : 0) });
    }
    cands.sort((a, b) => a.score - b.score);
    const chosen = [];
    if (overlap) { // mit Hint-Ersetzung: Stämme dürfen sich überlappen, jede Kante nur einmal
      const used = new Set(); for (const c of cands) { if (c.hi <= c.lo || used.has('l' + c.lo) || used.has('h' + c.hi) || chosen.some((s) => s.lo === c.lo && s.hi === c.hi)) continue; used.add('l' + c.lo); used.add('h' + c.hi); chosen.push(c); if (chosen.length >= 24) break; }
    } else
    for (const c of cands) { if (c.hi <= c.lo) continue; if (chosen.some((s) => !(c.hi < s.lo || c.lo > s.hi))) continue; chosen.push(c); if (chosen.length >= 12) break; }
    return chosen.sort((a, b) => a.lo - b.lo);
  };
  const H = pair(hE, 1);
  if (zones && zones.length) { const used = (v) => H.some((s) => Math.abs(s.lo - v) <= 1 || Math.abs(s.hi - v) <= 1); const add = [];
    for (const z of zones) { const top = z[0] > 0; /* Grundlinie und Unterlängen-Zonen sind untere Zonen */ let best = null;
      for (const e of hE) { if (e.p < z[0] - 1 || e.p > z[1] + 1) continue; const isTop = e.dir === -sgn; if (isTop !== top) continue; const v = Math.round(e.p); if (used(v) || add.some((g) => g.e === v)) continue; if (!best || e.b - e.a > best.b - best.a) best = e; }
      if (best) { const v = Math.round(best.p); const g = top ? { lo: v, hi: v - 20, e: v } : { lo: v + 21, hi: v, e: v };
        if (!H.concat(add).some((s) => { const [a0, a1] = [Math.min(s.lo, s.hi), Math.max(s.lo, s.hi)]; const [b0, b1] = [Math.min(g.lo, g.hi), Math.max(g.lo, g.hi)]; return !(b1 < a0 || b0 > a1); })) add.push(g); } }
    for (const g of add) { delete g.e; H.push(g); } H.sort((a, b) => Math.min(a.lo, a.hi) - Math.min(b.lo, b.hi)); }
  return { h: H, v: pair(vE, -1) };
}
// Charstring-Operationen (für den angepassten opentype.js-Schreiber): hstem/vstem mit relativen Werten
// Hint-Ersetzung (hintmask) wie beim Autohint von Glyphs/AFDKO: überlappende Stämme werden nie gleichzeitig aktiv.
// Gibt null zurück, wenn sich keine Stämme überlappen (dann reichen hstem/vstem), sonst { masks: {Befehlsindex: [Bytes]} }.
const lohi = (s) => [Math.min(s.lo, s.hi), Math.max(s.lo, s.hi)];
export function hintMasks(commands, st) {
  const all = st.h.map((s) => ({ s, d: 'h' })).concat(st.v.map((s) => ({ s, d: 'v' }))); const n = all.length; if (!n) return null;
  const clash = (a, b) => { if (a.d !== b.d) return false; const [a0, a1] = lohi(a.s), [b0, b1] = lohi(b.s); return a0 <= b1 + 0.5 && b0 <= a1 + 0.5; };
  let any = false; for (let i = 0; i < n && !any; i++) for (let j = i + 1; j < n; j++) if (clash(all[i], all[j])) { any = true; break; }
  if (!any) return null;
  const pts = commands.map((c) => (c.type === 'Z' ? null : [c.x, c.y]));
  const needs = (i) => { const p = pts[i]; if (!p) return []; const o = []; all.forEach((h, k) => { const [a, b] = lohi(h.s); const v = h.d === 'h' ? p[1] : p[0]; if (Math.abs(v - a) < 1 || Math.abs(v - b) < 1) o.push(k); }); return o; };
  const fits = (set, k) => !set.some((j) => clash(all[j], all[k]));
  const masks = {}; let cur = null;
  for (let i = 0; i < commands.length; i++) {
    const nd = needs(i); if (cur && nd.every((k) => cur.includes(k))) continue;
    // neue Maske: zuerst die hier nötigen Stämme, dann vorausschauend weitere, solange nichts kollidiert; alte ohne Konflikt bleiben
    const set = []; for (const k of nd) if (fits(set, k)) set.push(k);
    for (let j = i + 1; j < commands.length; j++) { let stop = false; for (const k of needs(j)) { if (set.includes(k)) continue; if (fits(set, k)) set.push(k); else stop = true; } if (stop) break; }
    if (cur) for (const k of cur) if (!set.includes(k) && fits(set, k)) set.push(k);
    for (let k = 0; k < n; k++) if (!set.includes(k) && fits(set, k) && !all.some((x, j) => j !== k && clash(x, all[k]))) set.push(k); // Stämme ohne Konflikt immer an
    const bytes = new Array(Math.ceil(n / 8)).fill(0); for (const k of set) bytes[k >> 3] |= 0x80 >> (k & 7); masks[i] = bytes; cur = set;
  }
  return { masks };
}
export function stemOps(st, lsbShift = 0, hm = false) {
  const ops = [];
  const emit = (list, opName, opVal, shift) => { if (!list.length) return; let prev = 0; for (const s of list) { ops.push({ name: 'v', type: 'NUMBER', value: s.lo + shift - prev }); ops.push({ name: 'w', type: 'NUMBER', value: s.hi - s.lo }); prev = s.hi + shift; } ops.push({ name: opName, type: 'OP', value: opVal }); };
  emit(st.h, hm ? 'hstemhm' : 'hstem', hm ? 18 : 1, 0); emit(st.v, hm ? 'vstemhm' : 'vstem', hm ? 23 : 3, lsbShift);
  return ops;
}
