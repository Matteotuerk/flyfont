// Ductus – Vorschau der eigenen TrueType-Anweisungen ohne Bytecode-Interpreter: die Hints der Ebene werden in derselben
// Bedeutung wie beim Export (ttinstruct.js compileGlyph) auf die Punkte angewendet – Snap (MDAP), Stem (MIRP mit cvt),
// Shift (SHP), Interpolate (IP), danach IUP und Deltas. Ergebnis: gehinteter Umriss in Schrifteinheiten, für die rote
// Linie (wie der rote Umriss im Glyphs-Instructor) und die Pixel der TrueType-Ansicht.
const RND = { 0: Math.round, 1: Math.ceil, 2: Math.floor };
const rnd = (v, r) => (r === 4 ? v : (RND[r] || Math.round)(v));
import { zoneFor, zoneThr } from './ttzones.js';
export function simulateHints(paths, hints, ppem, upm, stemVal, ctx) {
  const s = ppem / upm; const tt = (hints || []).filter((h) => h.tt); if (!tt.length) return null;
  // Punkte je Kontur in Umlaufreihenfolge: a, r, (nächstes) l, a … (wie On-/Off-Curve-Punkte im glyf)
  const P = paths.map((Pa) => { const seq = []; Pa.pts.forEach((q, i) => { seq.push({ i, k: 'l' }, { i, k: 'a' }, { i, k: 'r' }); }); return seq; });
  const res = paths.map((Pa) => ({ closed: Pa.closed, pts: Pa.pts.map((q) => ({ a: q.a.slice(), l: q.l.slice(), r: q.r.slice(), smooth: q.smooth })) }));
  for (const axis of [true, false]) { const c = axis ? 1 : 0; const hs = tt.filter((h) => !!h.h === axis); if (!hs.length) continue;
    const orig = paths.map((Pa) => Pa.pts.map((q) => ({ a: q.a[c] * s, l: q.l[c] * s, r: q.r[c] * s })));
    const cur = orig.map((C) => C.map((q) => ({ ...q }))); const touched = paths.map((Pa) => Pa.pts.map(() => ({})));
    const ok = (r) => r && orig[r[0]] && orig[r[0]][r[1]];
    const get = (r) => cur[r[0]][r[1]].a, org = (r) => orig[r[0]][r[1]].a;
    const set = (r, v) => { const q = cur[r[0]][r[1]], d = v - q.a; q.a = v; q.l += d; q.r += d; touched[r[0]][r[1]].a = true; }; // Griffe am Punkt bewegen sich mit (wie in Glyphs)
    const isT = (r) => !!touched[r[0]][r[1]].a;
    for (const h of hs) { if (!ok(h.o)) continue; const r = h.round != null ? h.round & 7 : undefined;
      if (h.tt === 'anchor') { const z = axis && ctx ? zoneFor(ctx, h, org(h.o) / s, ctx.gname) : null; // in einer Zone: auf die (gerundete) Zonenkante, Überhang erst ab cut-in 17/16 px bzw. ab TTFOvershootSuppressionBelowPPM
        if (z) { const zd = z.deltas && +z.deltas[ppem]; if (zd) { set(h.o, zd > 0 ? Math.ceil(z.pos * s) : Math.floor(z.pos * s)); continue; } /* Zonen-Delta (Font Info) */ let zp = (ctx.famThr > 0 && ppem < ctx.famThr && z.fpos != null ? z.fpos : z.pos) * s + zoneThr(ctx, z); /* Familienzone unter der Schwelle */ { const tz = z.align && (ctx.zones || []).find((x) => x.name === z.align && x !== z); if (tz) zp = Math.round(tz.pos * s + zoneThr(ctx, tz)) + Math.round((z.pos - tz.pos) * s); } /* Align: gerundeter Abstand zur Zielzone */ set(h.o, rnd(ppem < (ctx.ovs || 0) || Math.abs(zp - org(h.o)) <= 17 / 16 ? zp : org(h.o), r ?? 0)); } else set(h.o, rnd(org(h.o), r ?? 0)); continue; }
      if (h.tt === 'delta') continue;
      if (h.tt === 'stem') { if (!ok(h.t)) continue; if (!isT(h.o)) { const z = axis && ctx ? zoneFor(ctx, { ...h, tt: 'anchor' }, org(h.o) / s, ctx.gname) : null; const zp = z ? z.pos * s + zoneThr(ctx, z) : 0; set(h.o, Math.round(z && Math.abs(zp - org(h.o)) <= 17 / 16 ? zp : org(h.o))); } /* MIAP mit cut-in wie im Bytecode */ /* Ursprung in einer Zone: an die Zone (F79) */
        const d0 = org(h.t) - org(h.o); if (h.stem === -1) { set(h.t, get(h.o) + d0); continue; } /* No Stem: nur den Abstand halten */ const sv = h.stem != null && h.stem >= 0 && stemVal ? stemVal(h.stem) : 0; let w = sv > 0 ? sv * s : Math.abs(d0);
        if ((r ?? 0) !== 4) w = Math.max(ctx ? ctx.minDist : 1, rnd(w, r ?? 0)); set(h.t, get(h.o) + (d0 < 0 ? -w : w)); continue; }
      if (h.tt === 'shift') { if (!ok(h.t)) continue; let v = org(h.t) + (get(h.o) - org(h.o)); if ((r ?? 4) !== 4) v = rnd(v, r); set(h.t, v); continue; }
      if (h.tt === 'ip') { if (!ok(h.t) || !ok(h.p)) continue; const a0 = org(h.o), b0 = org(h.t), a1 = get(h.o), b1 = get(h.t);
        let v = b0 === a0 ? org(h.p) + (a1 - a0) : a1 + (org(h.p) - a0) * (b1 - a1) / (b0 - a0); if ((r ?? 4) !== 4) v = rnd(v, r); set(h.p, v); }
    }
    { /* Triple Hint: verbundene Stämme halten mindestens 1 px Abstand (wie der Bytecode in ttinstruct.js) */
      const tri = hs.filter((h) => h.tt === 'stem' && (h.round || 0) & 128 && ok(h.o) && ok(h.t)).map((h) => { const lo = org(h.o) <= org(h.t); return { bot: lo ? h.o : h.t, top: lo ? h.t : h.o }; }).sort((x, y) => org(x.bot) - org(y.bot));
      for (let i = 1; i < tri.length; i++) { const g = get(tri[i].bot) - get(tri[i - 1].top); if (g < 1) for (const r of [tri[i].bot, tri[i].top]) set(r, get(r) + 1 - g); } }
    // IUP: unberührte Punkte (auch Griffe) zwischen den berührten Nachbarn der Kontur einpassen bzw. mitschieben
    P.forEach((seq, ci) => {
      const val = (e, o) => (o ? orig : cur)[ci][e.i][e.k]; const isTouched = (e) => !!touched[ci][e.i].a; // Griffe gelten als berührt, wenn ihr Punkt berührt ist
      if (!seq.some(isTouched)) return; const n = seq.length;
      for (let k = 0; k < n; k++) { const e = seq[k]; if (isTouched(e)) continue;
        let a = -1, b = -1; for (let j = 1; j < n; j++) { const q = (k - j + n) % n; if (isTouched(seq[q])) { a = q; break; } } for (let j = 1; j < n; j++) { const q = (k + j) % n; if (isTouched(seq[q])) { b = q; break; } }
        const A = seq[a], B = seq[b]; const ao = val(A, 1), bo = val(B, 1), an = val(A), bn = val(B), v = val(e, 1);
        let nv; if (ao === bo) nv = v + (an - ao); else { const lo = Math.min(ao, bo), hi = Math.max(ao, bo); if (v <= lo) nv = v + ((ao <= bo ? an : bn) - lo); else if (v >= hi) nv = v + ((ao >= bo ? an : bn) - hi); else nv = an + (v - ao) * (bn - an) / (bo - ao); }
        cur[ci][e.i][e.k] = nv; } });
    // Deltas nach IUP (Achtelpixel)
    for (const h of hs) if (h.tt === 'delta' && ok(h.o)) { const v = (h.d || {})[ppem]; if (v) { const q = cur[h.o[0]][h.o[1]]; q.a += v; q.l += v; q.r += v; } }
    res.forEach((Pa, ci) => Pa.pts.forEach((q, i) => { const C = cur[ci][i]; q.a[c] = C.a / s; q.l[c] = C.l / s; q.r[c] = C.r / s; }));
  }
  return res;
}
