// Extra „Proof-PDF“: Andruck der aktuellen Schrift als PDF (A4), ohne fremde Bibliotheken außer pako (Kompression).
// Glyphen werden als Vektorpfade gezeichnet (keine Schrift-Einbettung nötig), Beschriftungen in Helvetica.
import { deflate } from 'pako';
import { glyphNameFor, normalizeName } from './names.js';
import { expandKerning } from './fontbuilder.js';

const W = 595.28, H = 841.89, M = 42;
const WIN = { 0x20ac: 0x80, 0x201a: 0x82, 0x201e: 0x84, 0x2026: 0x85, 0x2013: 0x96, 0x2014: 0x97, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2122: 0x99 };
const enc = (s) => { let o = ''; for (const ch of String(s)) { const c = ch.codePointAt(0); const b = c < 256 ? c : WIN[c] || 63; const x = String.fromCharCode(b); o += x === '(' || x === ')' || x === '\\' ? '\\' + x : x; } return o; };
const f = (n) => (Math.round(n * 100) / 100).toString();
// grobe Helvetica-Breiten (Mittelwert) zum Rechtsbündig-Setzen kleiner Beschriftungen
const tw = (s, size) => String(s).length * size * 0.52;

class Doc {
  constructor() { this.pages = []; }
  page() { const p = { ops: [] }; this.pages.push(p); this.cur = p; return p; }
  text(x, y, size, s, gray = 0) { this.cur.ops.push(f(gray) + ' g BT /F1 ' + f(size) + ' Tf ' + f(x) + ' ' + f(y) + ' Td (' + enc(s) + ') Tj ET'); }
  textB(x, y, size, s, gray = 0) { this.cur.ops.push(f(gray) + ' g BT /F2 ' + f(size) + ' Tf ' + f(x) + ' ' + f(y) + ' Td (' + enc(s) + ') Tj ET'); }
  line(x0, y0, x1, y1, gray = 0.8, w = 0.4) { this.cur.ops.push(f(gray) + ' G ' + f(w) + ' w ' + f(x0) + ' ' + f(y0) + ' m ' + f(x1) + ' ' + f(y1) + ' l S'); }
  rect(x, y, w, h, gray = 0.95) { this.cur.ops.push(f(gray) + ' g ' + f(x) + ' ' + f(y) + ' ' + f(w) + ' ' + f(h) + ' re f'); }
  raw(s) { this.cur.ops.push(s); }
  bytes() {
    const objs = []; const add = (s) => { objs.push(s); return objs.length; };
    const font1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const font2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const pagesId = objs.length + 1; objs.push(null);
    const kids = [];
    for (const p of this.pages) {
      const z = deflate(latin1(p.ops.join('\n'))); // Texte sind schon WinAnsi-kodiert (1 Byte je Zeichen)
      const cid = add({ stream: z });
      kids.push(add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + f(W) + ' ' + f(H) + '] /Resources << /Font << /F1 ' + font1 + ' 0 R /F2 ' + font2 + ' 0 R >> >> /Contents ' + cid + ' 0 R >>'));
    }
    objs[pagesId - 1] = '<< /Type /Pages /Kids [' + kids.map((k) => k + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>';
    const cat = add('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
    const chunks = [], offs = []; let pos = 0; const push = (u8) => { chunks.push(u8); pos += u8.length; };
    push(latin1('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
    objs.forEach((o, i) => {
      offs.push(pos);
      if (o && o.stream) { push(latin1((i + 1) + ' 0 obj\n<< /Length ' + o.stream.length + ' /Filter /FlateDecode >>\nstream\n')); push(o.stream); push(latin1('\nendstream\nendobj\n')); }
      else push(latin1((i + 1) + ' 0 obj\n' + o + '\nendobj\n'));
    });
    const xref = pos;
    let x = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n'; for (const o of offs) x += String(o).padStart(10, '0') + ' 00000 n \n';
    push(latin1(x + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'));
    const out = new Uint8Array(pos); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
  }
}
function latin1(s) { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }

// Glyphen-Pfad als PDF-Operatoren (Glyphen-Einheiten → Punkte: Maßstab s, Ursprung x,y)
function glyphPath(g, dx, s, x, y) {
  const P = (p) => f(x + (p[0] + dx) * s) + ' ' + f(y + p[1] * s);
  let o = '';
  for (const c of g.contours || []) {
    const pts = c.pts || []; const n = pts.length; if (n < 2) continue;
    o += P(pts[0].a) + ' m ';
    for (let i = 1; i <= n; i++) {
      const a = pts[i - 1], b = pts[i % n];
      const line = a.r[0] === a.a[0] && a.r[1] === a.a[1] && b.l[0] === b.a[0] && b.l[1] === b.a[1];
      o += line ? P(b.a) + ' l ' : P(a.r) + ' ' + P(b.l) + ' ' + P(b.a) + ' c ';
    }
    o += 'h ';
  }
  return o;
}

export function proofPDF(project, result, opts = {}) {
  const upm = +project.unitsPerEm || 1000, glyphs = result.glyphs || [], metrics = result.metrics || {};
  const byName = new Map(glyphs.map((g) => [g.name, g]));
  const names = glyphs.map((g) => g.name);
  const settingsOf = (n) => { const g = byName.get(n); return (g && g.settings) || {}; };
  const kern = expandKerning(project, names, settingsOf);
  const fam = project.familyName || 'Schrift', style = opts.style || '', date = opts.date || new Date().toLocaleDateString('de-AT');
  const sec = Object.assign({ cover: true, glyphs: true, waterfall: true, spacing: true, kerning: true, text: true }, opts.sections || {});
  const sample = opts.sample || 'Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich.';
  const doc = new Doc();
  let pageNo = 0;
  const footer = () => { pageNo++; doc.line(M, 30, W - M, 30, 0.85); doc.text(M, 18, 7, fam + (style ? ' ' + style : '') + '  ·  Proof ' + date, 0.45); doc.text(W - M - tw(String(pageNo), 7), 18, 7, String(pageNo), 0.45); };
  const toNames = (str) => { const out = []; for (const ch of str) { if (ch === '/') continue; const n = normalizeName(glyphNameFor(ch) || ''); out.push(byName.has(n) ? n : ch === ' ' ? '__sp' : null); } return out; };
  // Zeile setzen; gibt die Breite in pt zurück. missing → Platzhalter-Kasten
  const run = (x, y, size, list, withKern = true) => {
    const s = size / upm; let cx = x, ops = '';
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (!n) { doc.rect(cx + size * 0.05, y, size * 0.4, size * 0.6, 0.88); cx += size * 0.5; continue; }
      if (n === '__sp') { cx += size * 0.25; continue; }
      const g = byName.get(n), m = metrics[n] || { advance: upm * 0.5, dx: 0 };
      if (g && g.contours && g.contours.length) ops += glyphPath(g, m.dx || 0, s, cx, y);
      cx += m.advance * s;
      if (withKern && i + 1 < list.length && list[i + 1]) { const k = kern.get(n + '|' + list[i + 1]); if (k) cx += k.value * s; }
    }
    if (ops) doc.raw('0 g ' + ops + 'f');
    return cx - x;
  };
  const width = (size, list) => { const s = size / upm; let w = 0; for (let i = 0; i < list.length; i++) { const n = list[i]; w += n === '__sp' ? size * 0.25 : n ? (metrics[n] || { advance: upm * 0.5 }).advance * s : size * 0.5; const k = n && list[i + 1] ? kern.get(n + '|' + list[i + 1]) : null; if (k) w += k.value * s; } return w; };
  const wrap = (size, str, maxW) => { const words = str.split(' '), lines = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && width(size, toNames(t)) > maxW) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; };

  if (sec.cover) {
    doc.page();
    doc.text(M, H - M - 10, 9, 'Proof', 0.45);
    const big = toNames(opts.coverText || fam); let sz = 96; while (sz > 24 && width(sz, big) > W - 2 * M) sz -= 4;
    run(M, H * 0.58, sz, big);
    doc.textB(M, H * 0.58 - 40, 14, fam + (style ? ' ' + style : ''));
    doc.text(M, H * 0.58 - 60, 9, glyphs.length + ' Glyphen  ·  ' + (project.kerning || []).length + ' Kerning-Einträge  ·  UPM ' + upm + '  ·  ' + date, 0.35);
    const az = toNames('ABCDEFGHIJKLMNOPQRSTUVWXYZ'), lz = toNames('abcdefghijklmnopqrstuvwxyz'), nz = toNames('0123456789 ÄÖÜäöüß&?!€');
    run(M, 200, 22, az); run(M, 165, 22, lz); run(M, 130, 22, nz);
    footer();
  }
  if (sec.glyphs) {
    const cols = 8, cw = (W - 2 * M) / cols, ch = cw * 1.15, size = cw * 0.55; let i = 0;
    const list = glyphs.filter((g) => g.name !== '.notdef');
    while (i < list.length) {
      doc.page(); doc.textB(M, H - M, 11, 'Alle Glyphen');
      let y = H - M - 20 - ch;
      while (y > 40 && i < list.length) {
        for (let c = 0; c < cols && i < list.length; c++, i++) {
          const g = list[i], m = metrics[g.name] || { advance: upm * 0.5, dx: 0 }, x = M + c * cw;
          doc.line(x, y, x, y + ch, 0.9); doc.line(x, y, x + cw, y, 0.9);
          const s = size / upm, gx = x + (cw - m.advance * s) / 2, base = y + ch * 0.32;
          doc.line(gx, base, gx + m.advance * s, base, 0.85, 0.3);
          if (g.contours && g.contours.length) doc.raw('0 g ' + glyphPath(g, m.dx || 0, s, gx, base) + 'f');
          doc.text(x + 3, y + 4, 5.5, g.name.length > 22 ? g.name.slice(0, 21) + '…' : g.name, 0.4);
        }
        y -= ch;
      }
      footer();
    }
  }
  if (sec.waterfall) {
    doc.page(); doc.textB(M, H - M, 11, 'Größen');
    let y = H - M - 20;
    for (const sz of [72, 48, 36, 24, 18, 14, 12, 10, 9, 8]) {
      y -= sz * 1.25; if (y < 50) break;
      doc.text(M, y, 6, sz + ' pt', 0.5);
      const list = toNames(sample); let cut = list.length; while (cut > 1 && width(sz, list.slice(0, cut)) > W - 2 * M - 30) cut--;
      run(M + 30, y, sz, list.slice(0, cut));
    }
    footer();
  }
  if (sec.spacing) {
    doc.page(); doc.textB(M, H - M, 11, 'Abstände (wie in Glyphs: Glyphe zwischen n/o bzw. H/O)');
    let y = H - M - 40; const sz = 20;
    const lower = 'abcdefghijklmnopqrstuvwxyzäöüß'.split(''), upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ'.split(''), nums = '0123456789'.split('');
    const lines = [];
    for (const c of lower) lines.push('nn' + c + 'nn' + c + 'oo' + c + 'oo');
    for (const c of upper) lines.push('HH' + c + 'HH' + c + 'OO' + c + 'OO');
    for (const c of nums) lines.push('00' + c + '00' + c + '11' + c + '11');
    let x = M;
    for (const l of lines) {
      const w = width(sz, toNames(l));
      if (x > M && x + w > W - M) { x = M; y -= sz * 1.6; }
      if (y < 60) { footer(); doc.page(); y = H - M - 20; x = M; }
      run(x, y, sz, toNames(l), false); x += w + 26;
    }
    footer();
  }
  if (sec.kerning && (project.kerning || []).length) {
    // Einträge wie in der Kerning-Liste (Gruppen als Gruppe), stärkste zuerst; Gruppen werden mit ihrem ersten Mitglied gezeigt
    const member = (tok, side) => { tok = String(tok || ''); if (tok[0] !== '@') { const n = normalizeName(tok); return byName.has(n) ? n : null; } const gname = tok.slice(1); const g = glyphs.find((x) => (side === 'left' ? (x.settings || {}).rightGroup : (x.settings || {}).leftGroup) === gname); return g ? g.name : null; };
    const pairs = (project.kerning || []).map((k) => ({ k, a: member(k.left, 'left'), b: member(k.right, 'right'), v: Math.round(+k.value) })).filter((x) => x.a && x.b && x.v).sort((x, y) => x.v - y.v);
    const maxN = opts.maxKern || 240; let i = 0; const sz = 22, colW = (W - 2 * M) / 3;
    while (i < pairs.length && i < maxN) {
      doc.page(); doc.textB(M, H - M, 11, 'Kerning (' + pairs.length + ' Einträge' + (pairs.length > maxN ? ', die ' + maxN + ' stärksten' : '') + ')');
      let y = H - M - 20 - sz * 1.6;
      while (y > 50 && i < pairs.length && i < maxN) {
        for (let c = 0; c < 3 && i < pairs.length && i < maxN; c++, i++) {
          const { k, a, b, v } = pairs[i], x = M + c * colW;
          const up = (n) => /^[A-Z]/.test(n);
          const lst = [up(a) ? 'H' : 'n', a, b, up(b) ? 'H' : 'n'].map((n) => (byName.has(n) ? n : null));
          run(x, y, sz, lst); doc.text(x, y - 9, 6, k.left + ' ' + k.right + '  ' + v, 0.45);
        }
        y -= sz * 1.9;
      }
      footer();
    }
  }
  if (sec.text) {
    doc.page(); doc.textB(M, H - M, 11, 'Fließtext');
    const para = opts.paragraph || 'Franz jagt im komplett verwahrlosten Taxi quer durch Bayern. Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich. Victor jagt zwölf Boxkämpfer quer über den großen Sylter Deich. Falsches Üben von Xylophonmusik quält jeden größeren Zwerg. Typografie ist die Kunst, Inhalte lesbar zu machen – 1234567890 € & ?!';
    let y = H - M - 30;
    for (const [sz, lead] of [[14, 19], [11, 15], [9, 12.5]]) {
      doc.text(M, y + 4, 6, sz + '/' + lead + ' pt', 0.5); y -= lead;
      for (const l of wrap(sz, para, W - 2 * M)) { run(M, y, sz, toNames(l)); y -= lead; }
      y -= 24;
    }
    footer();
  }
  return doc.bytes();
}
