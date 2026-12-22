// Ductus – Adobe Type 1 (.pfb / .pfa) lesen. Eigene Umsetzung nach der öffentlichen Spezifikation
// „Adobe Type 1 Font Format“ (eexec- und Charstring-Verschlüsselung, Type-1-Charstrings mit Flex und seac).
// Ergebnis: Kopfdaten + je Glyphe Breite und Zeichenbefehle (M/L/C/Z wie opentype.js) oder seac-Bauteile.

const STD = ('space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at ' +
  'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde').split(' ');
const STD_HI = { 161: 'exclamdown', 162: 'cent', 163: 'sterling', 164: 'fraction', 165: 'yen', 166: 'florin', 167: 'section', 168: 'currency', 169: 'quotesingle', 170: 'quotedblleft', 171: 'guillemotleft', 172: 'guilsinglleft', 173: 'guilsinglright', 174: 'fi', 175: 'fl',
  177: 'endash', 178: 'dagger', 179: 'daggerdbl', 180: 'periodcentered', 182: 'paragraph', 183: 'bullet', 184: 'quotesinglbase', 185: 'quotedblbase', 186: 'quotedblright', 187: 'guillemotright', 188: 'ellipsis', 189: 'perthousand', 191: 'questiondown',
  193: 'grave', 194: 'acute', 195: 'circumflex', 196: 'tilde', 197: 'macron', 198: 'breve', 199: 'dotaccent', 200: 'dieresis', 202: 'ring', 203: 'cedilla', 205: 'hungarumlaut', 206: 'ogonek', 207: 'caron', 208: 'emdash',
  225: 'AE', 227: 'ordfeminine', 232: 'Lslash', 233: 'Oslash', 234: 'OE', 235: 'ordmasculine', 241: 'ae', 245: 'dotlessi', 248: 'lslash', 249: 'oslash', 250: 'oe', 251: 'germandbls' };
export function standardEncoding(code) { if (code >= 32 && code < 127) return STD[code - 32]; return STD_HI[code] || null; }

const latin1 = (u8, a = 0, b = u8.length) => { let s = ''; for (let i = a; i < b; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(b, i + 8192))); return s; };
function decrypt(u8, r, skip) { const out = new Uint8Array(Math.max(0, u8.length - skip)); for (let i = 0; i < u8.length; i++) { const c = u8[i]; const p = c ^ (r >> 8); r = ((c + r) * 52845 + 22719) & 0xffff; if (i >= skip) out[i - skip] = p; } return out; }

/* PFB-Abschnitte (0x80 0x01 Text, 0x80 0x02 binär) oder PFA (Text mit hexadezimalem eexec-Teil) in Klartext + verschlüsselten Teil zerlegen */
function split(u8) {
  if (u8[0] === 0x80) { const clear = [], bin = []; let i = 0;
    while (i + 6 <= u8.length && u8[i] === 0x80 && u8[i + 1] !== 3) { const t = u8[i + 1]; const n = u8[i + 2] | (u8[i + 3] << 8) | (u8[i + 4] << 16) | (u8[i + 5] << 24); const d = u8.subarray(i + 6, i + 6 + n); if (t === 2) bin.push(d); else if (!bin.length) clear.push(d); i += 6 + n; }
    const cat = (a) => { const n = a.reduce((s, x) => s + x.length, 0); const o = new Uint8Array(n); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; };
    return { clear: latin1(cat(clear)), enc: cat(bin) }; }
  const s = latin1(u8); const k = s.indexOf('eexec'); if (k < 0) throw new Error('not a Type 1 font (no eexec section)');
  let j = k + 5; while (j < s.length && /\s/.test(s[j])) j++;
  const rest = s.slice(j); const hex = /^[0-9A-Fa-f]{4}/.test(rest) && !/[^0-9A-Fa-f\s]/.test(rest.slice(0, 512));
  if (!hex) return { clear: s.slice(0, k), enc: u8.subarray(j) };
  const h = rest.replace(/[^0-9A-Fa-f]/g, ''); const end = h.length - (h.length % 2); const o = new Uint8Array(end / 2); for (let i = 0; i < end; i += 2) o[i / 2] = parseInt(h.substr(i, 2), 16);
  return { clear: s.slice(0, k), enc: o };
}
const str = (s, key) => { const m = s.match(new RegExp('/' + key + '\\s*\\(((?:\\\\.|[^)\\\\])*)\\)')); return m ? m[1].replace(/\\(.)/g, '$1') : null; };
const num = (s, key) => { const m = s.match(new RegExp('/' + key + '\\s+(-?[\\d.]+)')); return m ? +m[1] : null; };
const arr = (s, key) => { const m = s.match(new RegExp('/' + key + '\\s*[\\[{]([^\\]}]*)[\\]}]')); return m ? m[1].trim().split(/\s+/).map(Number) : null; };

export function isType1(u8) { if (u8[0] === 0x80 && u8[1] === 1) return true; const h = latin1(u8, 0, Math.min(64, u8.length)); return /^%!(PS-AdobeFont|FontType1)/.test(h); }

export function parseType1(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const { clear, enc } = split(u8); const priv = decrypt(enc, 55665, 4); const P = latin1(priv);
  const info = { fontName: (clear.match(/\/FontName\s*\/(\S+)/) || [])[1] || '', familyName: str(clear, 'FamilyName'), fullName: str(clear, 'FullName'), weight: str(clear, 'Weight'), version: str(clear, 'version'),
    notice: str(clear, 'Notice'), copyright: str(clear, 'Copyright'), italicAngle: num(clear, 'ItalicAngle') || 0, underlinePosition: num(clear, 'UnderlinePosition'), underlineThickness: num(clear, 'UnderlineThickness'),
    isFixedPitch: /\/isFixedPitch\s+true/.test(clear), fontMatrix: arr(clear, 'FontMatrix') || [0.001, 0, 0, 0.001, 0, 0], bbox: arr(clear, 'FontBBox') || [0, 0, 0, 0],
    blueValues: arr(P, 'BlueValues') || [], otherBlues: arr(P, 'OtherBlues') || [], stdHW: arr(P, 'StdHW'), stdVW: arr(P, 'StdVW'), stemSnapH: arr(P, 'StemSnapH'), stemSnapV: arr(P, 'StemSnapV') };
  // Kodierung: StandardEncoding oder „dup code /name put“
  const encoding = new Map();
  if (/\/Encoding\s+StandardEncoding/.test(clear)) { for (let c = 0; c < 256; c++) { const n = standardEncoding(c); if (n) encoding.set(c, n); } }
  else { const re = /dup\s+(\d+)\s*\/([^\s/\]]+)\s+put/g; let m; while ((m = re.exec(clear))) encoding.set(+m[1], m[2]); }
  const lenIV = num(P, 'lenIV') ?? 4;
  // Subrs und CharStrings aus dem binären Private-Teil holen (RD/-| gefolgt von genau n Bytes)
  const subrs = []; { const si = P.indexOf('/Subrs'); if (si >= 0) { const re = /dup\s+(\d+)\s+(\d+)\s+(RD|-\|)\s/g; re.lastIndex = si; let m; const stop = P.indexOf('/CharStrings');
    while ((m = re.exec(P)) && (stop < 0 || m.index < stop)) { const start = m.index + m[0].length; const n = +m[2]; subrs[+m[1]] = decrypt(priv.subarray(start, start + n), 4330, lenIV); re.lastIndex = start + n; } } }
  const chars = new Map(); { const ci = P.indexOf('/CharStrings'); if (ci < 0) throw new Error('Type 1 font without CharStrings');
    const re = /\/([^\s/]+)\s+(\d+)\s+(RD|-\|)\s/g; re.lastIndex = ci + 12; let m;
    while ((m = re.exec(P))) { const start = m.index + m[0].length; const n = +m[2]; chars.set(m[1], decrypt(priv.subarray(start, start + n), 4330, lenIV)); re.lastIndex = start + n; } }
  const glyphs = []; for (const [name, cs] of chars) { try { glyphs.push({ name, ...runCharstring(cs, subrs) }); } catch (e) { glyphs.push({ name, width: 0, cmds: [], error: e.message }); } }
  return { info, encoding, glyphs };
}

/* Type-1-Charstring ausführen → Breite + Befehle; seac → Bauteile */
function runCharstring(cs, subrs) {
  const cmds = []; let x = 0, y = 0, width = 0, sbx = 0, seac = null; const st = []; let ps = []; let flex = null; let open = false; let depth = 0;
  const moveTo = (nx, ny) => { if (flex) { flex.push([nx, ny]); x = nx; y = ny; return; } if (open) cmds.push({ type: 'Z' }); cmds.push({ type: 'M', x: nx, y: ny }); open = true; x = nx; y = ny; };
  const lineTo = (nx, ny) => { cmds.push({ type: 'L', x: nx, y: ny }); x = nx; y = ny; };
  const curveTo = (x1, y1, x2, y2, x3, y3) => { cmds.push({ type: 'C', x1, y1, x2, y2, x: x3, y: y3 }); x = x3; y = y3; };
  const run = (code) => {
    if (++depth > 20) throw new Error('subroutines nested too deeply');
    for (let i = 0; i < code.length;) {
      const v = code[i++];
      if (v >= 32) { if (v <= 246) st.push(v - 139); else if (v <= 250) st.push((v - 247) * 256 + code[i++] + 108); else if (v <= 254) st.push(-(v - 251) * 256 - code[i++] - 108); else { st.push((code[i] << 24 | code[i + 1] << 16 | code[i + 2] << 8 | code[i + 3]) | 0); i += 4; } continue; }
      switch (v) {
        case 1: case 3: st.length = 0; break; // hstem/vstem
        case 4: moveTo(x, y + st[0]); st.length = 0; break;
        case 5: lineTo(x + st[0], y + st[1]); st.length = 0; break;
        case 6: lineTo(x + st[0], y); st.length = 0; break;
        case 7: lineTo(x, y + st[0]); st.length = 0; break;
        case 8: { const [a, b, c, d, e, f] = st; curveTo(x + a, y + b, x + a + c, y + b + d, x + a + c + e, y + b + d + f); st.length = 0; break; }
        case 9: if (open) { cmds.push({ type: 'Z' }); open = false; } st.length = 0; break;
        case 10: { const n = st.pop(); const s = subrs[n]; if (s) run(s); break; }
        case 11: depth--; return;
        case 13: sbx = st[0]; width = st[1]; x = sbx; y = 0; st.length = 0; break; // hsbw
        case 14: if (open) { cmds.push({ type: 'Z' }); open = false; } st.length = 0; depth--; return 'end';
        case 21: moveTo(x + st[0], y + st[1]); st.length = 0; break;
        case 22: moveTo(x + st[0], y); st.length = 0; break;
        case 30: { const [a, b, c, d] = st; curveTo(x, y + a, x + b, y + a + c, x + b + d, y + a + c); st.length = 0; break; } // vhcurveto
        case 31: { const [a, b, c, d] = st; curveTo(x + a, y, x + a + b, y + c, x + a + b, y + c + d); st.length = 0; break; } // hvcurveto
        case 12: { const e = code[i++];
          if (e === 0 || e === 1 || e === 2) st.length = 0; // dotsection, vstem3, hstem3
          else if (e === 6) { const [asb, adx, ady, bc, ac] = st; seac = { base: standardEncoding(bc), accent: standardEncoding(ac), dx: adx - asb + sbx, dy: ady }; st.length = 0; if (open) { cmds.push({ type: 'Z' }); open = false; } depth--; return 'end'; }
          else if (e === 7) { sbx = st[0]; width = st[2]; x = sbx; y = st[1]; st.length = 0; } // sbw
          else if (e === 12) { const b = st.pop(), a = st.pop(); st.push(a / b); }
          else if (e === 16) { const idx = st.pop(), n = st.pop(); const args = st.splice(st.length - n, n);
            if (idx === 1) { flex = []; ps = []; }
            else if (idx === 0 && flex) { const p = flex; flex = null; // p[0] Bezugspunkt, dann 6 Punkte = zwei Kurven
              if (p.length >= 7) { curveTo(p[1][0], p[1][1], p[2][0], p[2][1], p[3][0], p[3][1]); curveTo(p[4][0], p[4][1], p[5][0], p[5][1], p[6][0], p[6][1]); }
              ps = [args[2], args[1]]; }
            else if (idx === 3) ps = [3]; /* Hint-Ersetzung: pop liefert die Subr-Nummer 3 */
            else ps = args.slice().reverse(); }
          else if (e === 17) st.push(ps.length ? ps.pop() : 0);
          else if (e === 33) { x = st[0]; y = st[1]; st.length = 0; } // setcurrentpoint
          else st.length = 0;
          break; }
        default: st.length = 0;
      }
    }
    depth--;
  };
  run(cs);
  return seac ? { width, cmds: [], seac } : { width, cmds };
}
