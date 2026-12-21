// Glyphs-3-Eigenschaften (properties) → Einträge der name-Tabelle, auch in weiteren Sprachen
export const FIXED = { familyNames: 'familyName', designers: 'designer', designerURL: 'designerURL', manufacturers: 'manufacturer', copyrights: 'copyright', licenses: 'license' };
// OpenType-Sprach-Tags wie in Glyphs, mit Windows-Sprachkennung für die name-Tabelle
export const LANGS = [['ENG', 'English', 0x409], ['DEU', 'German', 0x407], ['FRA', 'French', 0x40c], ['ITA', 'Italian', 0x410], ['ESP', 'Spanish', 0xc0a], ['NLD', 'Dutch', 0x413],
  ['PTG', 'Portuguese', 0x816], ['PTB', 'Portuguese (Brazil)', 0x416], ['SVE', 'Swedish', 0x41d], ['DAN', 'Danish', 0x406], ['NOR', 'Norwegian', 0x414], ['FIN', 'Finnish', 0x40b],
  ['ISL', 'Icelandic', 0x40f], ['PLK', 'Polish', 0x415], ['CSY', 'Czech', 0x405], ['SKY', 'Slovak', 0x41b], ['HUN', 'Hungarian', 0x40e], ['ROM', 'Romanian', 0x418],
  ['HRV', 'Croatian', 0x41a], ['SLV', 'Slovenian', 0x424], ['TRK', 'Turkish', 0x41f], ['ELL', 'Greek', 0x408], ['RUS', 'Russian', 0x419], ['UKR', 'Ukrainian', 0x422],
  ['BGR', 'Bulgarian', 0x402], ['SRB', 'Serbian', 0xc1a], ['HEB', 'Hebrew', 0x40d], ['ARA', 'Arabic', 0x401], ['FAR', 'Persian', 0x429], ['HIN', 'Hindi', 0x439],
  ['THA', 'Thai', 0x41e], ['VIT', 'Vietnamese', 0x42a], ['IND', 'Indonesian', 0x421], ['JAN', 'Japanese', 0x411], ['KOR', 'Korean', 0x412],
  ['ZHS', 'Chinese (Simplified)', 0x804], ['ZHT', 'Chinese (Traditional)', 0x404], ['ZHH', 'Chinese (Hong Kong)', 0xc04], ['CAT', 'Catalan', 0x403]];
// Für den Export: Namen in weiteren Sprachen und zusätzliche Einträge der name-Tabelle
const NID = { familyNames: 1, designers: 9, manufacturers: 8, copyrights: 0, licenses: 13, trademarks: 7, descriptions: 10, sampleTexts: 19, compatibleFullNames: 18, postscriptFullNames: 4, manufacturerURL: 11, licenseURL: 14, versionString: 5, uniqueID: 3, WWSFamilyName: 21, designerURL: 12 };
export function nameRecordsOf(props) {
  const out = [];
  for (const x of props || []) {
    const nid = NID[x.key]; if (nid == null) continue;
    if (x.value !== undefined && !x.values) { if (!FIXED[x.key] && x.value !== '') out.push({ nid, lid: 0x409, text: String(x.value) }); continue; }
    for (const v of x.values || []) { if (v.value === '' || v.value == null) continue; if (v.language === 'dflt') { if (!FIXED[x.key]) out.push({ nid, lid: 0x409, text: String(v.value) }); continue; } const L = LANGS.find((q) => q[0] === v.language); if (L) out.push({ nid, lid: L[2], text: String(v.value) }); }
  }
  return out;
}
