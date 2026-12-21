// esbuild-Plugin: opentype.js schreibt PostScript-Stämme (glyph.psHints) direkt nach der Breite in die CFF-Charstrings.
// Ohne diese Ergänzung gingen manuelle Hints und „Autohint“ beim OTF-Export verloren.
import fs from 'fs';
export const opentypeHints = {
  name: 'opentype-hints',
  setup(b) {
    b.onLoad({ filter: /opentype\.js[\\/]dist[\\/]opentype\.m?js$/ }, (args) => {
      let src = fs.readFileSync(args.path, 'utf8');
      const re = /^(\s*)ops\.push\(\{ name: "width", type: "NUMBER", value: glyph\.advanceWidth \}\);/m;
      if (!src.includes('glyph.psHints') && re.test(src)) src = src.replace(re, (m, ind) => m + '\n' + ind + '}\n' + ind + 'if (glyph.psHints && version < 2) { for (const h of glyph.psHints) ops.push(h);');
      // Hint-Ersetzung: vor einem Pfadbefehl hintmask (19) + Maskenbytes einfügen (glyph.psMasks[Befehlsindex])
      const re2 = /^(\s*)let cmd = path\.commands\[i\];/m;
      if (!src.includes('glyph.psMasks') && re2.test(src)) src = src.replace(re2, (m, ind) => m + '\n' + ind + 'if (glyph.psMasks && glyph.psMasks[i] && version < 2) { ops.push({ name: "hintmask", type: "OP", value: 19 }); for (const b of glyph.psMasks[i]) ops.push({ name: "mask", type: "BYTE", value: b }); }');
      return { contents: src, loader: 'js' };
    });
  },
};
