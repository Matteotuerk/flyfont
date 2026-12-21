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
      // Flex (12 35): zwei Kurven ab Befehl i als ein flex-Befehl (glyph.psFlex = Menge der Befehlsindizes), fd = 50
      const re3 = /^(\s*)if \(glyph\.psMasks && glyph\.psMasks\[i\] && version < 2\).*$/m;
      if (!src.includes('glyph.psFlex') && re3.test(src)) src = src.replace(re3, (m, ind) => m + '\n' + ind + 'if (glyph.psFlex && glyph.psFlex.has(i) && version < 2 && cmd.type === "C" && path.commands[i + 1] && path.commands[i + 1].type === "C") { const c2 = path.commands[i + 1]; let px = x, py = y; for (const [qx, qy] of [[cmd.x1, cmd.y1], [cmd.x2, cmd.y2], [cmd.x, cmd.y], [c2.x1, c2.y1], [c2.x2, c2.y2], [c2.x, c2.y]]) { const rx = Math.round(qx), ry = Math.round(qy); ops.push({ name: "dx", type: "NUMBER", value: rx - px }); ops.push({ name: "dy", type: "NUMBER", value: ry - py }); px = rx; py = ry; } ops.push({ name: "fd", type: "NUMBER", value: 50 }); ops.push({ name: "escape", type: "OP", value: 12 }); ops.push({ name: "flex", type: "OP", value: 35 }); x = px; y = py; i += 1; continue; }');
      return { contents: src, loader: 'js' };
    });
  },
};
