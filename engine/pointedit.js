// Punkte bearbeiten wie in Glyphs: Punkt mit Griffen, nur Griffe, Nudge (Kurve behält Form), Gleiten (Punkt zwischen den Griffen),
// Griffwinkel und -länge eintippen, beide Griffe gleich lang, Rundung aufs Raster mit bestmöglichem Winkel.
// Bewusst in ES3 geschrieben: dieselbe Datei läuft im Panel und (eingebettet) als Illustrator-Skript.
// Datenform: paths = [{closed, pts:[{a:[x,y], l:[x,y], r:[x,y], smooth:bool, sel:'a'|'l'|'r'|'lr'|''}]}]
// l = Griff davor (zum vorigen Punkt), r = Griff danach (zum nächsten Punkt), wie Illustrators left/rightDirection.

function peCopy(paths) {
  var out = [], i, k;
  for (i = 0; i < paths.length; i++) {
    var p = paths[i], q = {}, key;
    for (key in p) if (p.hasOwnProperty(key) && key !== 'pts') q[key] = p[key];
    q.pts = [];
    for (k = 0; k < p.pts.length; k++) {
      var s = p.pts[k];
      q.pts.push({ a: [s.a[0], s.a[1]], l: [s.l[0], s.l[1]], r: [s.r[0], s.r[1]], smooth: !!s.smooth, sel: s.sel || '' });
    }
    out.push(q);
  }
  return out;
}
function peLen(v) { return Math.sqrt(v[0] * v[0] + v[1] * v[1]); }
function peSub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
function peAdd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function peMul(a, s) { return [a[0] * s, a[1] * s]; }
function peHasL(p) { return peLen(peSub(p.l, p.a)) > 1e-6; }
function peHasR(p) { return peLen(peSub(p.r, p.a)) > 1e-6; }
// Winkel in Grad: 0 = nach rechts, gegen den Uhrzeigersinn (y nach oben)
function peAngle(v) { var d = Math.atan2(v[1], v[0]) * 180 / Math.PI; if (d < 0) d += 360; return Math.round(d * 100) / 100; }
function peNormAng(d) { d = d % 360; if (d < 0) d += 360; return d; }
function peAngDiff(a, b) { var d = Math.abs(peNormAng(a) - peNormAng(b)); return d > 180 ? 360 - d : d; }
function peFromAng(a, len, deg) { var r = deg * Math.PI / 180; return [a[0] + Math.cos(r) * len, a[1] + Math.sin(r) * len]; }

// Gegengriff eines glatten Punkts auf eine Linie bringen (Länge bleibt, außer len angegeben)
function peAlignOpp(p, moved, len) {
  var other = moved === 'l' ? 'r' : 'l';
  var v = peSub(p[moved], p.a), L = peLen(v), oL = len !== undefined ? len : peLen(peSub(p[other], p.a));
  if (L < 1e-6 || oL < 1e-6) return;
  p[other] = peAdd(p.a, peMul(v, -oL / L));
}

// Bestmöglicher Rasterpunkt für einen Griff mit Winkel deg und Länge len (Winkel zählt vor Länge)
function peGridHandle(a, len, deg, grid) {
  var ideal = peFromAng(a, len, deg);
  if (!(grid > 0)) return { p: ideal, angle: peNormAng(deg), len: len };
  var R = Math.max(2, Math.ceil(0.12 * len / grid)), best = null, i, j;
  var cx = Math.round(ideal[0] / grid), cy = Math.round(ideal[1] / grid);
  for (i = -R; i <= R; i++) for (j = -R; j <= R; j++) {
    var q = [(cx + i) * grid, (cy + j) * grid], v = peSub(q, a), L = peLen(v);
    if (L < 1e-6 || Math.abs(L - len) > Math.max(1.5 * grid, 0.04 * len)) continue;
    var dA = peAngDiff(peAngle(v), deg), sc = dA + 0.1 * Math.abs(L - len) / grid;
    if (!best || sc < best.sc - 1e-9) best = { sc: sc, p: q, angle: peAngle(v), len: L };
  }
  if (!best) { var rp = [Math.round(ideal[0] / grid) * grid, Math.round(ideal[1] / grid) * grid]; best = { p: rp, angle: peAngle(peSub(rp, a)), len: peLen(peSub(rp, a)) }; }
  return best;
}
// beide Griffe eines glatten Punkts aufs Raster: möglichst genau gegenüber und nahe am Wunschwinkel
function peGridPair(a, lenR, lenL, deg, grid) {
  if (!(grid > 0)) return { r: peFromAng(a, lenR, deg), l: peFromAng(a, lenL, deg + 180), angle: peNormAng(deg) };
  var R = Math.max(2, Math.ceil(0.12 * Math.max(lenR, lenL) / grid)), best = null, i, j, m, n;
  var ir = peFromAng(a, lenR, deg), il = peFromAng(a, lenL, deg + 180);
  var rx = Math.round(ir[0] / grid), ry = Math.round(ir[1] / grid), lx = Math.round(il[0] / grid), ly = Math.round(il[1] / grid);
  var rc = [], lc = [];
  for (i = -R; i <= R; i++) for (j = -R; j <= R; j++) {
    var q = [(rx + i) * grid, (ry + j) * grid], v = peSub(q, a), L = peLen(v);
    if (L > 1e-6 && Math.abs(L - lenR) <= Math.max(1.5 * grid, 0.04 * lenR)) rc.push({ p: q, ang: peAngle(v), len: L, e: peAngDiff(peAngle(v), deg) + 0.1 * Math.abs(L - lenR) / grid });
    var q2 = [(lx + i) * grid, (ly + j) * grid], v2 = peSub(q2, a), L2 = peLen(v2);
    if (L2 > 1e-6 && Math.abs(L2 - lenL) <= Math.max(1.5 * grid, 0.04 * lenL)) lc.push({ p: q2, ang: peAngle(v2), len: L2, e: peAngDiff(peAngle(v2), deg + 180) + 0.1 * Math.abs(L2 - lenL) / grid });
  }
  if (!rc.length || !lc.length) { var g1 = peGridHandle(a, lenR, deg, grid), g2 = peGridHandle(a, lenL, deg + 180, grid); return { r: g1.p, l: g2.p, angle: g1.angle, angleL: g2.angle, kink: peAngDiff(g1.angle, g2.angle + 180) }; }
  rc.sort(function (x, y) { return x.e - y.e; }); lc.sort(function (x, y) { return x.e - y.e; });
  rc = rc.slice(0, 30); lc = lc.slice(0, 30);
  for (m = 0; m < rc.length; m++) for (n = 0; n < lc.length; n++) {
    var col = peAngDiff(rc[m].ang, lc[n].ang + 180); // Abweichung von „glatt“
    var sc = rc[m].e + lc[n].e + 4 * col;
    if (!best || sc < best.sc - 1e-9) best = { sc: sc, r: rc[m].p, l: lc[n].p, angle: rc[m].ang, angleL: lc[n].ang, kink: col };
  }
  return best;
}

function peSelected(p) { return !!p.sel; }
// Verschieben um dx/dy
// op.target: 'auto' (nach Auswahl), 'anchor' (Punkt mit Griffen), 'l', 'r', 'both' (Griffe)
// op.mode: 'normal', 'nudge' (Nachbargriffe proportional, Kurve behält Form), 'slide' (Punkt gleitet zwischen festen Griffen), 'keepDir' (Griff nur länger/kürzer)
// op.equal: Gegengriff gleich lang machen
function peMove(paths, op) {
  var out = peCopy(paths), d = [+op.dx || 0, +op.dy || 0], target = op.target || 'auto', mode = op.mode || 'normal', i, k, moved = 0;
  for (i = 0; i < out.length; i++) {
    var P = out[i], pts = P.pts, n = pts.length, orig = paths[i].pts;
    var movesAnchor = [];
    for (k = 0; k < n; k++) {
      var s = pts[k].sel;
      movesAnchor.push(!!s && (target === 'anchor' || (target === 'auto' && s === 'a')));
    }
    for (k = 0; k < n; k++) {
      var p = pts[k]; if (!p.sel) continue;
      var t = target === 'auto' ? (p.sel === 'a' ? 'anchor' : p.sel === 'lr' ? 'both' : p.sel) : target;
      if (t === 'anchor') {
        if (mode === 'slide') {
          var dir = peHasL(p) && peHasR(p) ? peSub(p.r, p.l) : peHasR(p) ? peSub(p.r, p.a) : peHasL(p) ? peSub(p.a, p.l) : null;
          if (!dir) continue;
          var u = peMul(dir, 1 / peLen(dir)), s1 = d[0] * u[0] + d[1] * u[1];
          // nicht über die Griffe hinaus
          var lo = peHasL(p) ? -peLen(peSub(p.a, p.l)) + 0.5 : -1e9, hi = peHasR(p) ? peLen(peSub(p.r, p.a)) - 0.5 : 1e9;
          s1 = Math.max(lo, Math.min(hi, s1));
          p.a = peAdd(p.a, peMul(u, s1)); moved++;
          continue;
        }
        p.a = peAdd(p.a, d); p.l = peAdd(p.l, d); p.r = peAdd(p.r, d); moved++;
        if (mode === 'nudge') {
          // Nachbarsegmente: Griff des festen Nachbarn proportional mitziehen
          var nb = [[k - 1, 'r'], [k + 1, 'l']], z;
          for (z = 0; z < 2; z++) {
            var j = nb[z][0];
            if (P.closed) j = (j + n) % n; else if (j < 0 || j >= n) continue;
            if (movesAnchor[j]) continue;
            var B = orig[j], h = nb[z][1], H = B[h], A0 = orig[k].a;
            if (peLen(peSub(H, B.a)) < 1e-6) continue;
            var seg = peSub(B.a, A0), sl = seg[0] * seg[0] + seg[1] * seg[1]; if (sl < 1e-9) continue;
            var tt = ((H[0] - A0[0]) * seg[0] + (H[1] - A0[1]) * seg[1]) / sl; tt = Math.max(0, Math.min(1, tt));
            pts[j][h] = peAdd(H, peMul(d, 1 - tt));
            if (pts[j].smooth) peAlignOpp(pts[j], h);
          }
        }
      } else {
        var hs = t === 'both' ? ['l', 'r'] : [t], m;
        for (m = 0; m < hs.length; m++) {
          var hk = hs[m];
          if (mode === 'keepDir') {
            var v = peSub(p[hk], p.a), L = peLen(v); if (L < 1e-6) continue;
            var uu = peMul(v, 1 / L), sp = d[0] * uu[0] + d[1] * uu[1];
            p[hk] = peAdd(p.a, peMul(uu, Math.max(0, L + sp)));
            if (op.grid > 0) { // Raster: den Rasterpunkt nehmen, der am besten auf der Griff-Achse liegt (Winkel bleibt so gut wie möglich)
              var g = op.grid, T = p[hk], tl = Math.max(0, L + sp), best = null, bs = 1e18, gx, gy;
              for (gx = Math.round(T[0] / g) - 3; gx <= Math.round(T[0] / g) + 3; gx++) for (gy = Math.round(T[1] / g) - 3; gy <= Math.round(T[1] / g) + 3; gy++) {
                var c = [gx * g, gy * g], w = peSub(c, p.a), al = w[0] * uu[0] + w[1] * uu[1]; if (al <= 0) continue;
                var perp = Math.abs(w[0] * uu[1] - w[1] * uu[0]), sc = perp / al * 1000 + Math.abs(al - tl) / g;
                if (sc < bs) { bs = sc; best = c; } }
              if (best) { p[hk] = best; p.gridKeep = (p.gridKeep || '') + hk; }
            }
          } else p[hk] = peAdd(p[hk], d);
          moved++;
        }
        if (hs.length === 1) {
          if (p.smooth) peAlignOpp(p, hs[0], op.equal ? peLen(peSub(p[hs[0]], p.a)) : undefined);
          else if (op.equal) { var oth = hs[0] === 'l' ? 'r' : 'l', ov = peSub(p[oth], p.a), oL = peLen(ov), nL = peLen(peSub(p[hs[0]], p.a)); if (oL > 1e-6) p[oth] = peAdd(p.a, peMul(ov, nL / oL)); }
        }
      }
    }
    if (op.grid > 0 && mode !== 'slide') peRoundSel(P, op.grid);
  }
  return { paths: out, moved: moved };
}
function peRoundSel(P, g) {
  for (var k = 0; k < P.pts.length; k++) {
    var p = P.pts[k]; if (!p.sel) continue;
    p.a = [Math.round(p.a[0] / g) * g, Math.round(p.a[1] / g) * g];
    if (!(p.gridKeep && p.gridKeep.indexOf('l') >= 0)) p.l = [Math.round(p.l[0] / g) * g, Math.round(p.l[1] / g) * g];
    if (!(p.gridKeep && p.gridKeep.indexOf('r') >= 0)) p.r = [Math.round(p.r[0] / g) * g, Math.round(p.r[1] / g) * g];
    delete p.gridKeep;
  }
}
// erster ausgewählter Punkt
function peFirst(paths) {
  for (var i = 0; i < paths.length; i++) for (var k = 0; k < paths[i].pts.length; k++) if (paths[i].pts[k].sel) return { i: i, k: k };
  return null;
}
// Info für die Punkt-Box (Koordinaten relativ zu base = Ursprung der Glyphe)
function peInfo(paths, base) {
  var f = peFirst(paths), cnt = 0, i, k, bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  base = base || [0, 0];
  for (i = 0; i < paths.length; i++) for (k = 0; k < paths[i].pts.length; k++) {
    var q = paths[i].pts[k]; if (!q.sel) continue; cnt++;
    bx0 = Math.min(bx0, q.a[0]); by0 = Math.min(by0, q.a[1]); bx1 = Math.max(bx1, q.a[0]); by1 = Math.max(by1, q.a[1]);
  }
  if (!f) return { count: 0 };
  var p = paths[f.i].pts[f.k], r3 = function (v) { return Math.round(v * 1000) / 1000; };
  var vl = peSub(p.l, p.a), vr = peSub(p.r, p.a);
  return {
    count: cnt, path: f.i, index: f.k, smooth: !!p.smooth, sel: p.sel,
    x: r3(p.a[0] - base[0]), y: r3(p.a[1] - base[1]),
    lx: r3(p.l[0] - base[0]), ly: r3(p.l[1] - base[1]), rx: r3(p.r[0] - base[0]), ry: r3(p.r[1] - base[1]),
    hasL: peHasL(p), hasR: peHasR(p), angL: peHasL(p) ? peAngle(vl) : null, angR: peHasR(p) ? peAngle(vr) : null,
    lenL: r3(peLen(vl)), lenR: r3(peLen(vr)),
    bounds: cnt > 1 ? { x: r3(bx0 - base[0]), y: r3(by0 - base[1]), w: r3(bx1 - bx0), h: r3(by1 - by0) } : null
  };
}
// Werte des ersten ausgewählten Punkts setzen (relativ zu base). v: {x,y,lx,ly,rx,ry,angL,angR,angBoth,lenL,lenR,equal}
// grid > 0: Ergebnis aufs Raster, Winkel so genau wie möglich. Rückgabe: {paths, info, note}
function peSet(paths, v, base, grid) {
  var out = peCopy(paths), f = peFirst(out), note = [];
  base = base || [0, 0];
  if (!f) return { paths: out, info: { count: 0 }, note: 'Kein Punkt ausgewählt.' };
  var p = out[f.i].pts[f.k];
  if (v.x !== undefined || v.y !== undefined) {
    var nx = v.x !== undefined ? +v.x + base[0] : p.a[0], ny = v.y !== undefined ? +v.y + base[1] : p.a[1], d = [nx - p.a[0], ny - p.a[1]];
    p.a = peAdd(p.a, d); p.l = peAdd(p.l, d); p.r = peAdd(p.r, d);
  }
  if (v.lx !== undefined || v.ly !== undefined) { p.l = [v.lx !== undefined ? +v.lx + base[0] : p.l[0], v.ly !== undefined ? +v.ly + base[1] : p.l[1]]; if (p.smooth) peAlignOpp(p, 'l', v.equal ? peLen(peSub(p.l, p.a)) : undefined); }
  if (v.rx !== undefined || v.ry !== undefined) { p.r = [v.rx !== undefined ? +v.rx + base[0] : p.r[0], v.ry !== undefined ? +v.ry + base[1] : p.r[1]]; if (p.smooth) peAlignOpp(p, 'r', v.equal ? peLen(peSub(p.r, p.a)) : undefined); }
  var lenL = v.lenL !== undefined ? +v.lenL : peLen(peSub(p.l, p.a)), lenR = v.lenR !== undefined ? +v.lenR : peLen(peSub(p.r, p.a));
  if (v.equal) { var e = v.lenL !== undefined && v.lenR === undefined ? lenL : v.lenR !== undefined && v.lenL === undefined ? lenR : (lenL + lenR) / 2; lenL = lenR = e; }
  var angL = peHasL(p) ? peAngle(peSub(p.l, p.a)) : null, angR = peHasR(p) ? peAngle(peSub(p.r, p.a)) : null;
  if (v.angBoth !== undefined && v.angBoth !== '') {
    // beide zusammen drehen: Griff danach bekommt den Winkel, der davor dreht um denselben Betrag mit
    var target = peNormAng(+v.angBoth), delta = angR !== null ? target - angR : angL !== null ? target + 180 - angL : 0;
    if (angR === null && angL === null) { angR = 0; angL = 180; }
    if (angR === null) angR = peNormAng(angL + 180);
    if (angL === null) angL = peNormAng(angR + 180);
    angR = peNormAng(angR + delta); angL = peNormAng(angL + delta);
  } else {
    if (v.angR !== undefined && v.angR !== '') { var dR = +v.angR - (angR === null ? +v.angR : angR); angR = peNormAng(+v.angR); if (p.smooth && angL !== null) angL = peNormAng(angL + dR); }
    if (v.angL !== undefined && v.angL !== '') { var dL = +v.angL - (angL === null ? +v.angL : angL); angL = peNormAng(+v.angL); if (p.smooth && angR !== null && !(v.angR !== undefined && v.angR !== '')) angR = peNormAng(angR + dL); }
  }
  var wantPair = p.smooth || (v.angBoth !== undefined && v.angBoth !== '' && Math.abs(peAngDiff(angL, angR + 180)) < 1e-6);
  if (angL !== null && lenL < 1e-6) lenL = 0;
  if (angR !== null && lenR < 1e-6) lenR = 0;
  var changedHandles = v.angL !== undefined || v.angR !== undefined || v.angBoth !== undefined || v.lenL !== undefined || v.lenR !== undefined || v.equal;
  if (grid > 0) p.a = [Math.round(p.a[0] / grid) * grid, Math.round(p.a[1] / grid) * grid];
  if (changedHandles) {
    if (wantPair && angL !== null && angR !== null && lenL > 0 && lenR > 0) {
      var pr = peGridPair(p.a, lenR, lenL, angR, grid);
      p.r = pr.r; p.l = pr.l;
      if (grid > 0 && pr.kink > 0.01) note.push('Auf dem Raster ist der Punkt nicht ganz glatt (Knick ' + Math.round(pr.kink * 100) / 100 + '°).');
    } else {
      if (angR !== null && lenR > 0) p.r = peGridHandle(p.a, lenR, angR, grid).p;
      if (angL !== null && lenL > 0) p.l = peGridHandle(p.a, lenL, angL, grid).p;
    }
  } else if (grid > 0) {
    p.l = [Math.round(p.l[0] / grid) * grid, Math.round(p.l[1] / grid) * grid];
    p.r = [Math.round(p.r[0] / grid) * grid, Math.round(p.r[1] / grid) * grid];
  }
  var info = peInfo(out, base);
  if (v.angR !== undefined && v.angR !== '' && info.angR !== null && peAngDiff(info.angR, +v.angR) > 0.005) note.push('Griff danach: ' + info.angR + '° statt ' + (+v.angR) + '° (nächster Rasterpunkt).');
  if (v.angL !== undefined && v.angL !== '' && info.angL !== null && peAngDiff(info.angL, +v.angL) > 0.005) note.push('Griff davor: ' + info.angL + '° statt ' + (+v.angL) + '° (nächster Rasterpunkt).');
  if (v.angBoth !== undefined && v.angBoth !== '' && info.angR !== null && peAngDiff(info.angR, +v.angBoth) > 0.005) note.push('Erreicht: ' + info.angR + '° statt ' + (+v.angBoth) + '° (nächster Rasterpunkt).');
  return { paths: out, info: info, note: note.join(' ') };
}

export { peCopy, peMove, peSet, peInfo, peGridHandle, peGridPair, peAngle };
