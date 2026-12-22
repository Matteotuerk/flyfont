// Ductus – Zeichensätze für Sprachen (eigene Zusammenstellung aus Unicode-Daten)
const R = (a, b) => { let s = ''; for (let c = a; c <= b; c++) s += String.fromCodePoint(c); return s; };
const up = (s) => s.toUpperCase();
const basic = R(0x41, 0x5a) + R(0x61, 0x7a);
const western = 'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞŸŒŠŽàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿœšžß';
const centralL = 'ąćčďđęěĺľłńňőŕřśšşţťůűźżžăâîșț'; const central = centralL + up(centralL).replace('SS', '');
const seL = 'ăâîșțđçëğışöüćčšž'; const southEast = seL + 'ĂÂÎȘȚĐÇËĞİŞÖÜĆČŠŽ';
const vietL = 'àáâãèéêìíòóôõùúýăđĩũơư' + [...R(0x1ea1, 0x1ef9)].filter((c, i) => i % 2 === 0).join('');
const vietU = 'ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯ' + [...R(0x1ea0, 0x1ef8)].filter((c, i) => i % 2 === 0).join('');
const pinyinL = 'āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü'; const pinyin = pinyinL + 'ĀÁǍÀĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙǕǗǙǛÜ';
const ipa = R(0x250, 0x2af) + 'ˈˌːˑ' + 'βθχ';
const panL = 'ɓɗǝɛƒɣƙŋɔʋƴɲʃʒẹọṣɖɩƭʉẽĩõũỹɑ'; const pan = panL + 'ƁƊƎƐƑƔƘŊƆƲƳƝƩƷẸỌṢƉƖƬɄẼĨÕŨỸⱭ';
const uniq = (s) => [...new Set([...s])].filter((c) => c.trim()).join('');
/* Doppelbyte-Codepage auslesen: alle Zeichen aus Lead-Byte lo..hi, Trail-Byte t0..t1 (nur echte CJK-/Hangul-Zeichen) */
function dbcs(enc, lo, hi, t0, t1) { let out = ''; try { const dec = new TextDecoder(enc); for (let a = lo; a <= hi; a++) for (let b = t0; b <= t1; b++) { if (b > 0x7e && b < 0xa1 && enc === 'big5') continue; const ch = dec.decode(new Uint8Array([a, b])); const cp = ch.codePointAt(0); if (ch.length === 1 && ((cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0xac00 && cp <= 0xd7a3))) out += ch; } } catch (e) { /* Codepage fehlt */ } return uniq(out); }
const lazy = (id, label, gen) => { let c = null; return { id, label, get chars() { return c ??= gen(); } }; };
export const LANGS = [
  { id: 'Latin', label: 'Latin', sub: [
    { id: 'basic', label: 'Basic', chars: uniq(basic) },
    { id: 'western', label: 'Western European', chars: uniq(western) },
    { id: 'central', label: 'Central European', chars: uniq(central) },
    { id: 'southeast', label: 'South Eastern European', chars: uniq(southEast) },
    { id: 'vietnamese', label: 'Vietnamese', chars: uniq(vietL + vietU) },
    { id: 'pinyin', label: 'Pinyin', chars: uniq(pinyin) },
    { id: 'ipa', label: 'IPA', chars: uniq(ipa) },
    { id: 'panafrican', label: 'Pan African', chars: uniq(pan) },
  ] },
  // weitere Schriftsysteme (in der Seitenleiste nur, wenn die Schrift Zeichen davon hat)
  { id: 'Greek', label: 'Greek', sample: 'Ωω', other: true, sub: [
    { id: 'basic', label: 'Basic', chars: uniq(R(0x391, 0x3a1) + R(0x3a3, 0x3a9) + R(0x3b1, 0x3c9) + 'ΆΈΉΊΌΎΏάέήίόύώϊϋΐΰΪΫ;·') },
    { id: 'polytonic', label: 'Polytonic', chars: uniq(R(0x1f00, 0x1f15) + R(0x1f18, 0x1f1d) + R(0x1f20, 0x1f45) + R(0x1f48, 0x1f4d) + R(0x1f50, 0x1f57) + R(0x1f60, 0x1f7d) + R(0x1f80, 0x1fb4)) },
  ] },
  { id: 'Cyrillic', label: 'Cyrillic', sample: 'Жж', other: true, sub: [
    { id: 'basic', label: 'Basic (Russian)', chars: uniq(R(0x410, 0x44f) + 'Ёё№') },
    { id: 'eastern', label: 'Ukrainian, Belarusian', chars: uniq('ЄєІіЇїҐґЎў') },
    { id: 'western', label: 'Serbian, Macedonian', chars: uniq('ЂђЈјЉљЊњЋћЏџЃѓЌќЅѕ') },
    { id: 'asian', label: 'Central Asian', chars: uniq('ҒғҚқҢңҮүҰұҲҳӘәӨөҺһ') },
  ] },
  { id: 'Armenian', label: 'Armenian', sample: 'Աա', other: true, sub: [{ id: 'basic', label: 'Basic', chars: uniq(R(0x531, 0x556) + R(0x561, 0x587) + '։') }] },
  { id: 'Georgian', label: 'Georgian', sample: 'ა', other: true, sub: [{ id: 'basic', label: 'Basic (Mkhedruli)', chars: uniq(R(0x10d0, 0x10f0)) }] },
  { id: 'Hebrew', label: 'Hebrew', sample: 'א', other: true, sub: [{ id: 'basic', label: 'Basic', chars: uniq(R(0x5d0, 0x5ea) + '־׳״') }] },
  { id: 'Arabic', label: 'Arabic', sample: 'ع', other: true, sub: [
    { id: 'basic', label: 'Basic', chars: uniq(R(0x621, 0x63a) + R(0x641, 0x64a) + R(0x64b, 0x652) + R(0x660, 0x669) + '،؛؟ـ') },
    { id: 'persian', label: 'Persian', chars: uniq('پچژگکیۀ' + R(0x6f0, 0x6f9)) },
    { id: 'urdu', label: 'Urdu', chars: uniq('ٹڈڑںھہےۓ') },
  ] },
  { id: 'Devanagari', label: 'Devanagari', sample: 'क', other: true, sub: [
    { id: 'basic', label: 'Basic', chars: uniq(R(0x901, 0x903) + R(0x905, 0x914) + R(0x915, 0x939) + R(0x93c, 0x94d) + '\u0950' + R(0x966, 0x96f) + '।॥') },
  ] },
  /* L1: Thai, Chinese, Japanese, Korean (Handbuch: weitere Schriften über die Häkchenliste; erscheinen von selbst, sobald die Schrift solche Glyphen hat).
     Große Sätze werden erst bei Bedarf aus den Standard-Codepages erzeugt (GB 2312, Big5, JIS X 0208, KS X 1001). */
  { id: 'Thai', label: 'Thai', sample: 'ก', other: true, sub: [{ id: 'basic', label: 'Basic', chars: uniq(R(0xe01, 0xe3a) + R(0xe3f, 0xe5b)) }] },
  { id: 'Chinese', label: 'Chinese', sample: '中', other: true, sub: [
    { id: 'punct', label: 'CJK Punctuation', chars: uniq(R(0x3000, 0x3003) + R(0x3008, 0x3011) + '\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f') },
    lazy('gb2312', 'Simplified (GB 2312 level 1)', () => dbcs('gbk', 0xb0, 0xd7, 0xa1, 0xfe)),
    lazy('big5', 'Traditional (Big5 common)', () => dbcs('big5', 0xa4, 0xc6, 0x40, 0xfe)),
  ] },
  { id: 'Japanese', label: 'Japanese', sample: 'あ', other: true, sub: [
    { id: 'kana', label: 'Kana', chars: uniq(R(0x3041, 0x3096) + R(0x309b, 0x309e) + R(0x30a1, 0x30fa) + R(0x30fc, 0x30fe) + '\u3001\u3002\u300c\u300d') },
    lazy('jis1', 'Kanji (JIS level 1)', () => dbcs('euc-jp', 0xb0, 0xcf, 0xa1, 0xfe)),
  ] },
  { id: 'Korean', label: 'Korean', sample: '한', other: true, sub: [
    { id: 'jamo', label: 'Jamo', chars: uniq(R(0x3131, 0x318e)) },
    lazy('ksx', 'Hangul (KS X 1001)', () => dbcs('euc-kr', 0xb0, 0xc8, 0xa1, 0xfe)),
  ] },
];