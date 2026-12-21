// TrueType/OpenType-Sammlungen (.ttc/.otc) öffnen: Schrift auswählen, als eigenständige Datei herauslösen
import { dialog } from './main.js';

export function isTTC(u8) { return u8.length > 12 && String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) === 'ttcf'; }
// alle Schriften der Sammlung als einzelne sfnt-Dateien
export function ttcFonts(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); const n = dv.getUint32(8); const out = [];
  for (let i = 0; i < n; i++) {
    const off = dv.getUint32(12 + 4 * i); const nt = dv.getUint16(off + 4); const recs = [];
    for (let k = 0; k < nt; k++) { const r = off + 12 + 16 * k; recs.push({ tag: dv.getUint32(r), sum: dv.getUint32(r + 4), o: dv.getUint32(r + 8), len: dv.getUint32(r + 12) }); }
    const head = 12 + 16 * nt; let size = head; for (const t of recs) size += (t.len + 3) & ~3;
    const f = new Uint8Array(size); const fv = new DataView(f.buffer); f.set(u8.subarray(off, off + 12), 0);
    let p = head; recs.forEach((t, k) => { const r = 12 + 16 * k; fv.setUint32(r, t.tag); fv.setUint32(r + 4, t.sum); fv.setUint32(r + 8, p); fv.setUint32(r + 12, t.len); f.set(u8.subarray(t.o, t.o + t.len), p); p += (t.len + 3) & ~3; });
    out.push(f);
  }
  return out;
}
// Name (Familie + Stil) aus der name-Tabelle für die Auswahl
export function sfntName(f) {
  const dv = new DataView(f.buffer, f.byteOffset, f.byteLength); const nt = dv.getUint16(4); let nameOff = -1;
  for (let k = 0; k < nt; k++) { const r = 12 + 16 * k; if (dv.getUint32(r) === 0x6e616d65) nameOff = dv.getUint32(r + 8); }
  if (nameOff < 0) return ''; const cnt = dv.getUint16(nameOff + 2), so = nameOff + dv.getUint16(nameOff + 4); const get = (id) => { let best = '';
    for (let i = 0; i < cnt; i++) { const r = nameOff + 6 + 12 * i; const pid = dv.getUint16(r), nid = dv.getUint16(r + 6), len = dv.getUint16(r + 8), o = so + dv.getUint16(r + 10); if (nid !== id) continue;
      if (pid === 3 || pid === 0) { let s = ''; for (let k = 0; k + 1 < len; k += 2) s += String.fromCharCode(dv.getUint16(o + k)); return s; } if (!best) best = String.fromCharCode(...f.subarray(o, o + len)); }
    return best; };
  return get(4) || [get(1), get(2)].filter(Boolean).join(' ');
}
export async function chooseFromTTC(u8, fileName) {
  const fonts = ttcFonts(u8); if (fonts.length === 1) return { data: fonts[0], index: 0 };
  const names = fonts.map((f, i) => sfntName(f) || 'Font ' + (i + 1));
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const r = await dialog('Open Font Collection', '<p>“' + esc(fileName) + '” contains ' + fonts.length + ' fonts. Which one should open?</p><div class="ttcList">' + names.map((n, i) => '<label class="chk"><input type="radio" name="ttcPick" value="' + i + '"' + (i ? '' : ' checked') + '> ' + esc(n) + '</label>').join('') + '</div>',
    [{ label: 'Cancel' }, { label: 'Open', primary: true, value: 'ok' }]);
  if (r !== 'ok') return null; const i = +((document.querySelector('[name="ttcPick"]:checked') || { value: 0 }).value); return { data: fonts[i], index: i, name: names[i] };
}
