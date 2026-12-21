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
];