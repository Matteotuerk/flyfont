// Flyfont – Zeichensätze für Sprachen (eigene Zusammenstellung aus Unicode-Daten)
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
];
