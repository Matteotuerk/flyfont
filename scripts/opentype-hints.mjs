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
      return { contents: src, loader: 'js' };
    });
  },
};
